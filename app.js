const $ = id => document.getElementById(id);
let datos;

// Crea elementos con texto plano (el contenido del Excel nunca se interpreta como HTML).
function el(tag, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...hijos);
  return e;
}
const fmt = n => n.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const COMPLETO = 0.9999;

function nivel(n, c) {
  const r = n / c.maxima, a = c.aprueba / c.maxima;
  if (n < c.aprueba) return { texto: "Bajo", color: "var(--mal)", icono: "💪" };
  if (r < a + (1 - a) * 0.5) return { texto: "Básico", color: "var(--medio)", icono: "🙂" };
  if (r < a + (1 - a) * 0.8) return { texto: "Alto", color: "var(--bien)", icono: "🌟" };
  return { texto: "Superior", color: "var(--bien)", icono: "🏆" };
}

// Una fila (actividad) o un grupo desplegable (corte, taller, quices...) con su promedio.
function vistaNodo(n, r, c, prof = 0) {
  const nombre = n.n + (n.w ? ` (${n.w.toLocaleString("es-CO")}%)` : "");
  let texto = "Pendiente";
  if (r.valor !== null) texto = fmt(r.valor) + (n.h && r.cob < COMPLETO ? " · parcial" : "");
  const cabeza = el("div", { className: "fila" },
    el("span", { className: "nom", textContent: n.h && prof > 0 && !/^promedio/i.test(n.n) ? "Promedio " + nombre.charAt(0).toLowerCase() + nombre.slice(1) : nombre }),
    el("span", { className: "val", textContent: texto }));
  const caja = [cabeza];
  if (r.valor !== null) {
    const relleno = el("span");
    relleno.style.background = nivel(r.valor, c).color;
    relleno.style.width = Math.max(0, Math.min(100, r.valor / c.maxima * 100)) + "%";
    caja.push(el("div", { className: "barra" }, relleno));
  }
  if (!n.h) return el("div", { className: "nota" }, ...caja);
  const d = el("details", { className: "grupo" });
  d.append(el("summary", {}, ...caja),
    el("div", { className: "hijos" }, ...n.h.map((x, k) => vistaNodo(x, r.hijos[k], c, prof + 1))));
  return d;
}

function bloqueResumen(principal, cob, c, esCorte) {
  const completo = cob >= COMPLETO;
  let consejo = "";
  if (!completo && !esCorte) {
    const falta = 1 - cob, necesita = (c.aprueba - principal * cob) / falta;
    consejo = necesita <= 0 ? "¡Ya tienes los puntos necesarios para aprobar!"
      : necesita > c.maxima ? "Habla con tu docente sobre las opciones para recuperar la materia."
      : `Para aprobar necesitas en promedio ${fmt(Math.ceil(necesita * 100) / 100)} en lo que falta.`;
  }
  const n = nivel(Math.round(principal * 100) / 100, c);
  const anillo = el("div", { className: "anillo" }, el("div", {},
    el("strong", { textContent: fmt(principal) }),
    el("span", { className: "suave", textContent: `de ${fmt(c.maxima)}` })));
  anillo.style.setProperty("--p", Math.min(100, principal / c.maxima * 100));
  anillo.style.setProperty("--c", n.color);
  const chip = el("span", { className: "etiqueta", textContent: `${n.icono} Desempeño ${n.texto}` });
  chip.style.background = n.color;
  const rotulo = esCorte ? (completo ? "Nota del corte" : `Corte con el ${Math.round(cob * 100)}% evaluado`)
                         : (completo ? "Nota definitiva" : `Definitiva con el ${Math.round(cob * 100)}% evaluado`);
  return el("div", { className: "resumen" }, anillo, el("div", {},
    el("p", { textContent: rotulo }), chip, el("p", { textContent: consejo })));
}

function tarjetaMateria(m, c, esCorte = false) {
  const est = c.estructuras[m.m] || [];
  const raiz = calcular({ h: est }, m.v);
  const final = typeof m.d === "number" ? m.d : null;
  const principal = final ?? raiz.valor;
  // Cada corte es un despegable; una materia suelta es una tarjeta normal.
  const t = el(esCorte ? "details" : "section", { className: esCorte ? "tarjeta corte" : "tarjeta" });
  const cuerpo = esCorte ? el("div", { className: "cuerpo" }) : t;
  if (esCorte) {
    const cab = [el("div", { className: "fila" }, el("h2", { textContent: m.m }),
      el("span", { className: "val", textContent: principal === null ? "Pendiente" : fmt(principal) }))];
    if (principal !== null) {
      const relleno = el("span");
      relleno.style.background = nivel(principal, c).color;
      relleno.style.width = Math.max(0, Math.min(100, principal / c.maxima * 100)) + "%";
      cab.push(el("div", { className: "barra" }, relleno));
    }
    t.append(el("summary", {}, ...cab), cuerpo);
  } else t.append(el("h2", { textContent: m.m }));
  if (principal !== null) cuerpo.append(bloqueResumen(principal, final !== null ? 1 : raiz.cob, c, esCorte));
  if (est.length) cuerpo.append(el("p", { className: "suave pista", textContent: "👇 Toca cada sección para ver el detalle de tus notas." }));
  est.forEach((x, k) => cuerpo.append(vistaNodo(x, raiz.hijos[k], c, 0)));
  for (const [nom, val] of m.t || [])
    cuerpo.append(el("div", { className: "nota" }, el("div", { className: "fila" },
      el("span", { textContent: nom }), el("span", { className: "val", textContent: val }))));
  return t;
}

// Inasistencias: total arriba; al desplegar, cada fecha con su tipo (justificada o injustificada).
function tarjetaFaltas(alumno) {
  const f = (alumno.faltas || []).slice().sort((a, b) => a[0].localeCompare(b[0]));
  const just = f.filter(x => x[1]).length, inj = f.length - just;
  const titulo = (n) => el("div", { className: "fila" }, el("h2", { textContent: "📅 Inasistencias" }), el("span", { className: "val", textContent: String(n) }));
  if (!f.length) return el("section", { className: "tarjeta" }, titulo(0), el("p", { className: "suave", textContent: "¡Sin inasistencias registradas! 🎉" }));
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const chips = el("div", { className: "chips" },
    el("span", { className: "insignia j", textContent: "✔ " + plural(just, "justificada", "justificadas") }),
    el("span", { className: "insignia i", textContent: "✖ " + plural(inj, "injustificada", "injustificadas") }));
  const lista = el("div", { className: "cuerpo" }, ...f.map(([iso, j, motivo, materia]) => {
    const [y, m, d] = iso.split("-").map(Number);
    let fecha = new Date(y, m - 1, d).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    fecha = fecha.charAt(0).toUpperCase() + fecha.slice(1);
    const detalle = [materia, motivo].filter(Boolean).join(" · ");
    return el("div", { className: "falta" },
      el("div", {}, el("strong", { textContent: fecha }), detalle ? el("div", { className: "suave", textContent: detalle }) : ""),
      el("span", { className: "insignia " + (j ? "j" : "i"), textContent: j ? "✔ Justificada" : "✖ Injustificada" }));
  }));
  return el("details", { className: "tarjeta corte" }, el("summary", {}, titulo(f.length), chips), lista);
}

// Definitiva total: ponderada con el porcentaje de cada hoja (corte).
function tarjetaCurso(alumno, c) {
  const r = calcularCurso(c, alumno.materias);
  const t = el("section", { className: "tarjeta" }, el("h2", { textContent: "🎓 Definitiva total" }));
  if (r.valor !== null) t.append(bloqueResumen(r.valor, r.cob, c, false));
  else t.append(el("p", { className: "suave", textContent: "Todavía no hay notas calificadas." }));
  c.cortes.forEach((k, j) => t.append(vistaNodo({ n: k.n, w: k.w }, { valor: r.cortes[j].valor, cob: r.cortes[j].cob, hijos: [] }, c)));
  return t;
}

async function iniciar() {
  try {
    const r = await fetch("datos.json", { cache: "no-store" });
    if (!r.ok) throw 0;
    datos = await r.json();
    const c = datos.config;
    $("titulo").textContent = "📚 " + c.titulo;
    $("campoClave").classList.toggle("oculto", !datos.requiereClave);
    $("clave").required = datos.requiereClave;
    $("subtitulo").textContent = `Escribe tu cédula${datos.requiereClave ? " y tu clave" : ""} · Actualizado el ${datos.publicado}`;
    $("boton").disabled = false;
  } catch {
    $("mensaje").textContent = "Todavía no hay notas publicadas o no se pudieron cargar.";
  }
}

$("formulario").addEventListener("submit", async ev => {
  ev.preventDefault();
  $("mensaje").textContent = ""; $("resultado").replaceChildren();
  $("boton").disabled = true; $("boton").textContent = "Buscando…";
  try {
    const { id, llave } = await derivar($("cedula").value, datos.requiereClave ? $("clave").value : "", deB64(datos.sal), datos.iter);
    const reg = datos.registros[id];
    if (!reg) throw 0;
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(reg.iv) }, llave, deB64(reg.d));
    const alumno = JSON.parse(new TextDecoder().decode(claro));
    const salir = el("button", { className: "secundario", textContent: "Cerrar consulta", type: "button" });
    salir.onclick = () => { $("resultado").replaceChildren(); $("formulario").reset(); $("formulario").classList.remove("oculto"); };
    const todo = el("button", { className: "secundario", textContent: "↕️ Desplegar todo", type: "button" });
    todo.onclick = () => {
      const ds = [...$("resultado").querySelectorAll("details")], abrir = ds.some(d => !d.open);
      ds.forEach(d => d.open = abrir);
      todo.textContent = abrir ? "↕️ Plegar todo" : "↕️ Desplegar todo";
    };
    const imprimir = el("button", { textContent: "🖨️ Imprimir o guardar en PDF", type: "button" });
    imprimir.onclick = () => print();
    $("resultado").append(
      el("section", { className: "tarjeta" }, el("h2", { textContent: `👋 Hola, ${alumno.nombre}` }), todo),
      ...(datos.config.cortes
        ? [tarjetaCurso(alumno, datos.config), ...(datos.config.conAsistencia ? [tarjetaFaltas(alumno)] : []), ...datos.config.cortes.map(k => alumno.materias.find(x => x.m === k.m)).filter(Boolean).map(m => tarjetaMateria(m, datos.config, true))]
        : [...(datos.config.conAsistencia ? [tarjetaFaltas(alumno)] : []), ...alumno.materias.map(m => tarjetaMateria(m, datos.config))]),
      imprimir, salir);
    $("formulario").reset(); $("formulario").classList.add("oculto");
  } catch {
    $("mensaje").textContent = `No encontramos notas con esos datos. Revisa la cédula${datos.requiereClave ? " y la clave" : ""}.`;
  } finally {
    $("boton").disabled = false; $("boton").textContent = "Ver mis notas";
  }
});
// Al imprimir, abrir todas las secciones.
addEventListener("beforeprint", () => document.querySelectorAll("#resultado details").forEach(d => d.open = true));
iniciar();
