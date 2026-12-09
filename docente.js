const $ = id => document.getElementById(id);
let alumnos = null, requiereClave = false, estructuras = {}, cortes = null, conAsistencia = false;
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

function valorCelda(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  if (typeof v === "number") return v;
  const t = String(v).trim();
  return /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : t;
}
function parseSeg(s) {
  const m = s.match(/\(\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/);
  return { nombre: (m ? s.replace(m[0], "") : s).trim(), peso: m ? Number(m[1].replace(",", ".")) : 0 };
}

const ES_FALTAS = ["inasistencias", "inasistencia", "faltas", "fallas", "asistencia"];
function parseFecha(v) {
  let y, m, d;
  if (typeof v === "number" && v > 20000 && v < 80000) {            // fecha de Excel (número de serie)
    const f = new Date((Math.floor(v) - 25569) * 864e5);
    [y, m, d] = [f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate()];
  } else {
    const t = String(v ?? "").trim();
    let x = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
    if (x) [y, m, d] = [+x[1], +x[2], +x[3]];
    else if ((x = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]];   // día/mes/año
    else return null;
  }
  const c = new Date(Date.UTC(y, m - 1, d));
  if (c.getUTCFullYear() !== y || c.getUTCMonth() !== m - 1 || c.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function parseTipo(v) {            // true = justificada, false = injustificada, null = no se entiende
  const t = norm(v);
  if (!t) return null;
  if (/^(inj|no|i$|sin)/.test(t)) return false;
  if (/^(just|si|j$|con)/.test(t)) return true;
  return null;
}

function leerLibro(libro, maxima) {
  const mapa = new Map(), errores = [], estr = {}, info = [];
  let hojasConClave = 0, hojas = 0, hojaFaltas = null;
  for (const materia of libro.SheetNames) {
    const E = t => errores.push(`Hoja "${materia}": ${t}`);
    if (ES_FALTAS.includes(norm(materia))) { hojaFaltas = materia; continue; }
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[materia], { header: 1, raw: true, defval: null });
    if (!filas.length) continue;
    const cab = filas[0].map(c => String(c ?? "").trim());
    const iCed = cab.findIndex(c => ["cedula", "documento", "cc", "identificacion"].includes(norm(c)));
    const iNom = cab.findIndex(c => norm(c).startsWith("nombre"));
    const iCla = cab.findIndex(c => norm(c) === "clave");
    if (iCed < 0 || iNom < 0) { E("faltan las columnas Cedula y Nombre."); continue; }
    hojas++; if (iCla >= 0) hojasConClave++;
    const datos = filas.slice(1).map((f, n) => ({ f, fila: n + 2 })).filter(x => !x.f.every(v => v === null || String(v).trim() === ""));

    // 1) Clasificar columnas: nota (actividad), definitiva escrita a mano, o texto (observaciones).
    const cols = [];
    cab.forEach((c, i) => {
      if (!c || [iCed, iNom, iCla].includes(i)) return;
      const segs = c.split(/[>|]/).map(parseSeg).filter(s => s.nombre);
      if (!segs.length) return;
      const vals = datos.map(x => valorCelda(x.f[i]));
      const ponderada = segs.some(s => s.peso);
      const hayNum = vals.some(v => typeof v === "number"), hayTxt = vals.some(v => typeof v === "string");
      const final = segs.length === 1 && /^(definitiva|nota final|final)$/.test(norm(segs[0].nombre));
      const texto = !final && !ponderada && (/^(observ|comentar|retroaliment)/.test(norm(segs.at(-1).nombre)) || (hayTxt && !hayNum));
      cols.push({ i, segs, final, texto, nombre: segs.at(-1).nombre });
    });

    // 2) Construir el árbol corte > categoría > actividad.
    const raiz = { h: [] }, hojasCol = [];
    for (const col of cols.filter(c => !c.texto && !c.final)) {
      let nodo = raiz;
      col.segs.forEach((s, k) => {
        const ultimo = k === col.segs.length - 1;
        let hijo = nodo.h.find(x => x.n === s.nombre);
        if (!hijo) { hijo = { n: s.nombre, w: s.peso }; nodo.h.push(hijo); }
        else if (s.peso) {
          if (hijo.w && hijo.w !== s.peso) E(`"${s.nombre}" aparece con porcentajes distintos (${hijo.w}% y ${s.peso}%).`);
          hijo.w = s.peso;
        }
        if (ultimo) {
          if (hijo.h || hijo.i !== undefined) E(`"${col.segs.map(x => x.nombre).join(" > ")}" está repetida o choca con otra columna.`);
          else { hijo.i = hojasCol.length; hojasCol.push(col); }
        } else {
          if (hijo.i !== undefined) E(`"${s.nombre}" es una actividad y también un grupo; usa nombres distintos.`);
          else hijo.h = hijo.h || [];
        }
        nodo = hijo;
      });
    }
    const validar = (nodo, ruta) => {
      if (!nodo.h) return;
      const con = nodo.h.filter(c => c.w > 0).length;
      if (con && con < nodo.h.length) E(`en ${ruta} algunos elementos tienen porcentaje y otros no.`);
      else if (con) {
        const s = nodo.h.reduce((a, c) => a + c.w, 0);
        if (Math.abs(s - 100) > 0.01) E(`en ${ruta} los porcentajes suman ${+s.toFixed(2)}% y deben sumar 100%.`);
      }
      nodo.h.forEach(c => validar(c, `"${c.n}"`));
    };
    validar(raiz, "la hoja");
    const colFinal = cols.find(c => c.final);
    if (!hojasCol.length && !colFinal) { E("no hay columnas de notas."); continue; }
    estr[materia] = raiz.h;
    const sh = parseSeg(materia); info.push({ m: materia, n: sh.nombre, w: sh.peso });

    // 3) Leer a cada estudiante.
    const vistas = new Set();
    for (const { f, fila } of datos) {
      const donde = `Hoja "${materia}", fila ${fila}`;
      const cedula = limpiarCedula(f[iCed]), nombre = String(f[iNom] ?? "").trim();
      const clave = iCla >= 0 ? String(f[iCla] ?? "").trim() : "";
      if (!cedula || !nombre) { errores.push(`${donde}: falta cédula o nombre.`); continue; }
      if (iCla >= 0 && !clave) { errores.push(`${donde}: falta la clave.`); continue; }
      if (vistas.has(cedula)) { errores.push(`${donde}: cédula repetida.`); continue; }
      vistas.add(cedula);
      const num = (col, v) => {
        if (v === null) return null;
        if (typeof v === "string") { errores.push(`${donde}: "${col.nombre}" debe ser un número.`); return null; }
        if (v < 0 || v > maxima) errores.push(`${donde}: "${col.nombre}" = ${v} está fuera de 0 a ${maxima}.`);
        return v;
      };
      const v = hojasCol.map(col => num(col, valorCelda(f[col.i])));
      const d = colFinal ? num(colFinal, valorCelda(f[colFinal.i])) : null;
      const t = cols.filter(c => c.texto).map(c => [c.nombre, String(f[c.i] ?? "").trim()]).filter(x => x[1]);
      const a = mapa.get(cedula) ?? { cedula, nombre, clave, materias: [] };
      if (a.clave !== clave) errores.push(`${donde}: la clave es distinta a la de otra hoja.`);
      a.materias.push({ m: materia, v, t, d });
      mapa.set(cedula, a);
    }
  }
  if (hojaFaltas) {
    const E = t => errores.push(`Hoja "${hojaFaltas}": ${t}`);
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[hojaFaltas], { header: 1, raw: true, defval: null });
    const cab = (filas[0] || []).map(c => norm(c));
    const col = nombres => cab.findIndex(c => nombres.includes(c));
    const iCed = col(["cedula", "documento", "cc", "identificacion"]), iFec = col(["fecha", "dia"]),
          iTip = col(["tipo", "justificada", "justificacion"]), iMot = col(["motivo", "observacion", "observaciones", "excusa", "detalle"]),
          iMat = col(["materia", "asignatura", "curso"]);
    if (iCed < 0 || iFec < 0 || iTip < 0) E("faltan las columnas Cedula, Fecha y Tipo (Justificada o Injustificada).");
    else {
      const vistas = new Set();
      filas.slice(1).forEach((f, n) => {
        if (f.every(v => v === null || String(v).trim() === "")) return;
        const donde = `Hoja "${hojaFaltas}", fila ${n + 2}`;
        const ced = limpiarCedula(f[iCed]), fecha = parseFecha(f[iFec]), just = parseTipo(f[iTip]), a = mapa.get(ced);
        if (!ced) return errores.push(`${donde}: falta la cédula.`);
        if (!a) return errores.push(`${donde}: la cédula ${ced} no está en las hojas de notas.`);
        if (!fecha) return errores.push(`${donde}: la fecha no es válida (usa una fecha de Excel o el formato 15/03/2026).`);
        if (just === null) return errores.push(`${donde}: en Tipo escribe Justificada o Injustificada.`);
        const mat = iMat >= 0 ? String(f[iMat] ?? "").trim() : "";
        const k = `${ced}|${fecha}|${norm(mat)}`;
        if (vistas.has(k)) return errores.push(`${donde}: esa falta está repetida.`);
        vistas.add(k);
        (a.faltas = a.faltas || []).push([fecha, just ? 1 : 0, iMot >= 0 ? String(f[iMot] ?? "").trim() : "", mat]);
      });
    }
  }
  if (hojasConClave && hojasConClave < hojas) errores.push("Si usas la columna Clave, debe estar en todas las hojas.");
  let cortes = null;
  const conPeso = info.filter(x => x.w > 0);
  if (conPeso.length && conPeso.length < info.length) errores.push("Si las hojas llevan porcentaje (por ejemplo «Primer Corte (30%)»), todas las hojas deben llevarlo.");
  else if (conPeso.length) {
    const t = conPeso.reduce((a, x) => a + x.w, 0);
    if (Math.abs(t - 100) > 0.01) errores.push(`Los porcentajes de las hojas suman ${+t.toFixed(2)}% y deben sumar 100%.`);
    else cortes = info;
  }
  return { alumnos: [...mapa.values()], errores, requiereClave: hojasConClave > 0, estr, cortes, conAsistencia: !!hojaFaltas };
}

function mostrarVista(lista) {
  const t = document.createElement("table");
  const fila = (celdas, tag) => { const tr = t.insertRow(); celdas.forEach(c => { const e = document.createElement(tag); e.textContent = c; tr.append(e); }); };
  const num = v => v === null ? "—" : v.toFixed(2);
  const rf = a => { const f = a.faltas || [], j = f.filter(x => x[1]).length; return `${f.length} (${j} just. / ${f.length - j} injust.)`; };
  const extra = a => conAsistencia ? [rf(a)] : [];
  if (cortes) {
    const cfg = { cortes, estructuras };
    fila(["Cédula", "Nombre", ...cortes.map(k => k.m), "Calificado", "Definitiva total", ...(conAsistencia ? ["Faltas"] : [])], "th");
    lista.slice(0, 10).forEach(a => {
      const r = calcularCurso(cfg, a.materias);
      fila([a.cedula, a.nombre, ...r.cortes.map(x => num(x.valor)), Math.round(r.cob * 100) + "%", num(r.valor), ...extra(a)], "td");
    });
  } else {
    fila(["Cédula", "Nombre", "Materia", "Calificado", "Definitiva hasta hoy", ...(conAsistencia ? ["Faltas"] : [])], "th");
    lista.slice(0, 10).forEach(a => a.materias.forEach(m => {
      const r = calcular({ h: estructuras[m.m] }, m.v);
      const def = typeof m.d === "number" ? m.d : r.valor;
      fila([a.cedula, a.nombre, m.m, (typeof m.d === "number" ? 100 : Math.round(r.cob * 100)) + "%", num(def), ...extra(a)], "td");
    }));
  }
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
    alumnos = r.alumnos; requiereClave = r.requiereClave; estructuras = r.estr; cortes = r.cortes; conAsistencia = r.conAsistencia;
    estado.className = "aviso ok"; estado.style.whiteSpace = "";
    estado.textContent = `✔ ${alumnos.length} estudiantes leídos. ${conAsistencia ? "Se incluirán las inasistencias. " : ""}${cortes ? "Se calculará la definitiva total con el porcentaje de cada hoja. " : ""}${requiereClave ? "Ingresarán con cédula y clave." : "Ingresarán solo con la cédula (agrega una columna Clave para mayor privacidad)."}`;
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
      new TextEncoder().encode(JSON.stringify({ nombre: a.nombre, materias: a.materias, faltas: a.faltas || [] })));
    registros.push([id, { iv: aB64(iv), d: aB64(d) }]);
  }
  registros.sort((x, y) => x[0].localeCompare(y[0])); // no conservar el orden de la lista
  return { config, requiereClave: conClave, publicado: new Date().toLocaleDateString("es-CO"),
           sal: aB64(sal), iter: ITERACIONES, registros: Object.fromEntries(registros) };
}

$("generar").addEventListener("click", async () => {
  const config = { titulo: $("titulo").value.trim() || "Consulta de notas", maxima: Number($("maxima").value), aprueba: Number($("aprueba").value), estructuras, cortes, conAsistencia };
  if (!(config.aprueba > 0 && config.aprueba < config.maxima)) { $("progreso").textContent = "Revisa la nota máxima y la mínima para aprobar."; return; }
  $("generar").disabled = true;
  const salida = await cifrar(alumnos, requiereClave, config);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(salida)], { type: "application/json" }));
  a.download = "datos.json"; a.click();
  $("progreso").textContent = "✔ datos.json descargado. Ahora súbelo a tu repositorio.";
  $("generar").disabled = false;
});
