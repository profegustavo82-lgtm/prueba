const $ = id => document.getElementById(id);
let alumnos = null, requiereClave = false;
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

function valorCelda(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  if (typeof v === "number") return v;
  const t = String(v).trim();
  return /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : t;
}

function leerLibro(libro, maxima) {
  const mapa = new Map(), errores = [];
  let hojasConClave = 0, hojas = 0;
  for (const materia of libro.SheetNames) {
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[materia], { header: 1, raw: true, defval: null });
    if (!filas.length) continue;
    const cab = filas[0].map(c => String(c ?? "").trim());
    const iCed = cab.findIndex(c => ["cedula", "documento", "cc", "identificacion"].includes(norm(c)));
    const iNom = cab.findIndex(c => norm(c).startsWith("nombre"));
    const iCla = cab.findIndex(c => norm(c) === "clave");
    if (iCed < 0 || iNom < 0) { errores.push(`Hoja "${materia}": faltan las columnas Cedula y Nombre.`); continue; }
    hojas++; if (iCla >= 0) hojasConClave++;
    const columnas = cab.map((c, i) => {
      if (!c || [iCed, iNom, iCla].includes(i)) return null;
      const p = c.match(/\(\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/);
      return { i, nombre: p ? c.replace(p[0], "").trim() : c, peso: p ? Number(p[1].replace(",", ".")) : 0,
               final: /^(definitiva|nota final|final)$/.test(norm(c)) };
    }).filter(Boolean);
    const suma = columnas.reduce((s, c) => s + (c.final ? 0 : c.peso), 0);
    if (suma > 100.01) errores.push(`Hoja "${materia}": los porcentajes suman ${suma}%.`);
    const vistas = new Set();
    filas.slice(1).forEach((f, n) => {
      if (f.every(v => v === null || String(v).trim() === "")) return;
      const donde = `Hoja "${materia}", fila ${n + 2}`;
      const cedula = limpiarCedula(f[iCed]), nombre = String(f[iNom] ?? "").trim();
      const clave = iCla >= 0 ? String(f[iCla] ?? "").trim() : "";
      if (!cedula || !nombre) return errores.push(`${donde}: falta cédula o nombre.`);
      if (iCla >= 0 && !clave) return errores.push(`${donde}: falta la clave.`);
      if (vistas.has(cedula)) return errores.push(`${donde}: cédula repetida.`);
      vistas.add(cedula);
      const items = columnas.map(c => {
        const valor = valorCelda(f[c.i]);
        if (typeof valor === "number" && (valor < 0 || valor > maxima) && (c.peso || c.final))
          errores.push(`${donde}: "${c.nombre}" = ${valor} está fuera de 0 a ${maxima}.`);
        if (typeof valor === "string" && (c.peso || c.final))
          errores.push(`${donde}: "${c.nombre}" debe ser un número.`);
        return { nombre: c.nombre, peso: c.peso, final: c.final, valor };
      });
      const a = mapa.get(cedula) ?? { cedula, nombre, clave, materias: [] };
      if (a.clave !== clave) errores.push(`${donde}: la clave es distinta a la de otra hoja.`);
      a.materias.push({ materia, items });
      mapa.set(cedula, a);
    });
  }
  if (hojasConClave && hojasConClave < hojas) errores.push("Si usas la columna Clave, debe estar en todas las hojas.");
  return { alumnos: [...mapa.values()], errores, requiereClave: hojasConClave > 0 };
}

function mostrarVista(lista) {
  const t = document.createElement("table");
  const fila = (celdas, tag) => { const tr = t.insertRow(); celdas.forEach(c => { const e = document.createElement(tag); e.textContent = c; tr.append(e); }); };
  fila(["Cédula", "Nombre", "Materia", "Notas"], "th");
  lista.slice(0, 8).forEach(a => a.materias.forEach(m =>
    fila([a.cedula, a.nombre, m.materia, m.items.map(i => `${i.nombre}: ${i.valor ?? "—"}`).join(" · ")], "td")));
  $("vista").replaceChildren(t);
}

async function procesar() {
  const f = $("archivo").files[0];
  alumnos = null; $("generar").disabled = true; $("vista").replaceChildren(); $("progreso").textContent = "";
  if (!f) return;
  const estado = $("estado");
  try {
    const r = leerLibro(XLSX.read(await f.arrayBuffer()), Number($("maxima").value));
    if (r.errores.length || !r.alumnos.length) {
      estado.className = "aviso error"; estado.style.whiteSpace = "pre-line";
      estado.textContent = "Corrige el Excel y vuelve a elegirlo:\n" + (r.errores.slice(0, 15).join("\n") || "No se encontraron estudiantes.");
      return;
    }
    alumnos = r.alumnos; requiereClave = r.requiereClave;
    estado.className = "aviso ok";
    estado.textContent = `✔ ${alumnos.length} estudiantes leídos. ${requiereClave ? "Ingresarán con cédula y clave." : "Ingresarán solo con la cédula (agrega una columna Clave para mayor privacidad)."}`;
    mostrarVista(alumnos);
    $("generar").disabled = false;
  } catch (e) {
    estado.className = "aviso error"; estado.textContent = "No se pudo leer el archivo.";
  }
}
$("archivo").addEventListener("change", procesar);
$("maxima").addEventListener("change", procesar);
$("archivo").addEventListener("click", e => e.target.value = "");

async function cifrar(lista, conClave, config) {
  const sal = crypto.getRandomValues(new Uint8Array(16)), registros = [];
  for (const [n, a] of lista.entries()) {
    $("progreso").textContent = `Protegiendo ${n + 1} de ${lista.length}…`;
    const { id, llave } = await derivar(a.cedula, conClave ? a.clave : "", sal, ITERACIONES);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const d = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, llave,
      new TextEncoder().encode(JSON.stringify({ nombre: a.nombre, materias: a.materias })));
    registros.push([id, { iv: aB64(iv), d: aB64(d) }]);
  }
  registros.sort((x, y) => x[0].localeCompare(y[0])); // no conservar el orden de la lista
  return { config, requiereClave: conClave, publicado: new Date().toLocaleDateString("es-CO"),
           sal: aB64(sal), iter: ITERACIONES, registros: Object.fromEntries(registros) };
}

$("generar").addEventListener("click", async () => {
  const config = { titulo: $("titulo").value.trim() || "Consulta de notas", maxima: Number($("maxima").value), aprueba: Number($("aprueba").value) };
  if (!(config.aprueba > 0 && config.aprueba < config.maxima)) { $("progreso").textContent = "Revisa la nota máxima y la mínima para aprobar."; return; }
  $("generar").disabled = true;
  const salida = await cifrar(alumnos, requiereClave, config);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(salida)], { type: "application/json" }));
  a.download = "datos.json"; a.click();
  $("progreso").textContent = "✔ datos.json descargado. Ahora súbelo a tu repositorio.";
  $("generar").disabled = false;
});
