const $ = id => document.getElementById(id);
let datos;

// Crea elementos usando texto plano (el contenido del Excel nunca se interpreta como HTML).
function el(tag, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...hijos);
  return e;
}
const fmt = n => n.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

function nivel(n, c) {
  const r = n / c.maxima, a = c.aprueba / c.maxima;
  if (n < c.aprueba) return { texto: "Bajo", color: "var(--mal)", icono: "💪" };
  if (r < a + (1 - a) * 0.5) return { texto: "Básico", color: "var(--medio)", icono: "🙂" };
  if (r < a + (1 - a) * 0.8) return { texto: "Alto", color: "var(--bien)", icono: "🌟" };
  return { texto: "Superior", color: "var(--bien)", icono: "🏆" };
}

function tarjetaMateria(m, c) {
  const t = el("section", { className: "tarjeta" }, el("h2", { textContent: m.materia }));
  const notas = m.items.filter(i => typeof i.valor === "number" && !i.final);
  const final = m.items.find(i => i.final && typeof i.valor === "number");
  const conPeso = m.items.filter(i => i.peso && !i.final);
  let principal = null, titulo = "", consejo = "";

  if (final) {
    principal = final.valor; titulo = final.nombre;
  } else if (conPeso.length) {
    const hechas = conPeso.filter(i => typeof i.valor === "number");
    const evaluado = hechas.reduce((s, i) => s + i.peso, 0);
    const puntos = hechas.reduce((s, i) => s + i.valor * i.peso, 0);
    const total = conPeso.reduce((s, i) => s + i.peso, 0);
    if (evaluado) {
      principal = puntos / evaluado;
      const falta = total - evaluado;
      titulo = falta > 0.01 ? `Promedio con el ${Math.round(evaluado / total * 100)}% evaluado` : "Nota definitiva";
      if (falta > 0.01) {
        const necesita = (c.aprueba * total - puntos) / falta;
        consejo = necesita <= 0 ? "¡Ya tienes los puntos necesarios para aprobar!"
          : necesita > c.maxima ? "Habla con tu docente sobre las opciones para recuperar la materia."
          : `Para aprobar necesitas en promedio ${fmt(Math.ceil(necesita * 100) / 100)} en lo que falta.`;
      }
    }
  } else if (notas.length) {
    principal = notas.reduce((s, i) => s + i.valor, 0) / notas.length;
    titulo = "Promedio de tus notas";
  }

  if (principal !== null) {
    const n = nivel(Math.round(principal * 100) / 100, c);
    const anillo = el("div", { className: "anillo" }, el("div", {},
      el("strong", { textContent: fmt(principal) }),
      el("span", { className: "suave", textContent: `de ${fmt(c.maxima)}` })));
    anillo.style.setProperty("--p", Math.min(100, principal / c.maxima * 100));
    anillo.style.setProperty("--c", n.color);
    const chip = el("span", { className: "etiqueta", textContent: `${n.icono} Desempeño ${n.texto}` });
    chip.style.background = n.color;
    t.append(el("div", { className: "resumen" }, anillo,
      el("div", {}, el("p", { textContent: titulo }), chip, el("p", { textContent: consejo }))));
  }

  for (const i of m.items) {
    if (i.final) continue;
    const num = typeof i.valor === "number";
    const nombre = i.nombre + (i.peso ? ` (${i.peso.toLocaleString("es-CO")}%)` : "");
    const caja = el("div", { className: "nota" }, el("div", { className: "fila" },
      el("span", { textContent: nombre }),
      el("span", { textContent: num ? fmt(i.valor) : (i.valor ?? "Pendiente") })));
    if (num) {
      const relleno = el("span");
      relleno.style.background = nivel(i.valor, c).color;
      relleno.style.width = Math.max(0, Math.min(100, i.valor / c.maxima * 100)) + "%";
      caja.append(el("div", { className: "barra" }, relleno));
    }
    t.append(caja);
  }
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
    const imprimir = el("button", { textContent: "🖨️ Imprimir o guardar en PDF", type: "button" });
    imprimir.onclick = () => print();
    $("resultado").append(
      el("section", { className: "tarjeta" }, el("h2", { textContent: `👋 Hola, ${alumno.nombre}` })),
      ...alumno.materias.map(m => tarjetaMateria(m, datos.config)), imprimir, salir);
    $("formulario").reset(); $("formulario").classList.add("oculto");
  } catch {
    $("mensaje").textContent = `No encontramos notas con esos datos. Revisa la cédula${datos.requiereClave ? " y la clave" : ""}.`;
  } finally {
    $("boton").disabled = false; $("boton").textContent = "Ver mis notas";
  }
});
iniciar();
