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
    el("span", { className: "nom", textContent: n.h && prof > 0 ? "Promedio " + nombre.charAt(0).toLowerCase() + nombre.slice(1) : nombre }),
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

function tarjetaMateria(m, c) {
  const est = c.estructuras[m.m] || [];
  const t = el("section", { className: "tarjeta" }, el("h2", { textContent: m.m }));
  const raiz = calcular({ h: est }, m.v);
  const final = typeof m.d === "number" ? m.d : null;
  const principal = final ?? raiz.valor;
  const completo = final !== null || raiz.cob >= COMPLETO;

  if (principal !== null) {
    let consejo = "";
    if (!completo) {
      const falta = 1 - raiz.cob, necesita = (c.aprueba - raiz.valor * raiz.cob) / falta;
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
    t.append(el("div", { className: "resumen" }, anillo, el("div", {},
      el("p", { textContent: completo ? "Nota definitiva" : `Definitiva con el ${Math.round(raiz.cob * 100)}% evaluado` }),
      chip, el("p", { textContent: consejo }))));
  }
  if (est.length) t.append(el("p", { className: "suave pista", textContent: "👇 Toca cada sección para ver el detalle de tus notas." }));
  est.forEach((x, k) => t.append(vistaNodo(x, raiz.hijos[k], c)));
  for (const [nom, val] of m.t || [])
    t.append(el("div", { className: "nota" }, el("div", { className: "fila" },
      el("span", { textContent: nom }), el("span", { className: "val", textContent: val }))));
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
      ...alumno.materias.map(m => tarjetaMateria(m, datos.config)), imprimir, salir);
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
