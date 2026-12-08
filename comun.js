// Funciones compartidas: cifrado de las notas (Web Crypto del navegador).
const ITERACIONES = 310000;
const limpiarCedula = v => String(v ?? "").replace(/[^0-9a-zA-Z]/g, "").toUpperCase();
const aB64 = b => { let s = ""; new Uint8Array(b).forEach(x => s += String.fromCharCode(x)); return btoa(s); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// De la cédula (y la clave) se obtiene el identificador del registro y la llave que lo descifra.
async function derivar(cedula, clave, sal, iter) {
  const base = await crypto.subtle.importKey("raw",
    new TextEncoder().encode(limpiarCedula(cedula) + "|" + String(clave ?? "").trim()),
    "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: sal, iterations: iter, hash: "SHA-256" }, base, 384));
  const llave = await crypto.subtle.importKey("raw", bits.slice(16), "AES-GCM", false, ["encrypt", "decrypt"]);
  return { id: aB64(bits.slice(0, 16)), llave };
}

// Cálculo ponderado por niveles. Cada nodo: {n,w,i} (actividad) o {n,w,h:[...]} (grupo).
// Devuelve {valor, cob, hijos}: valor = promedio de lo ya calificado, cob = fracción (0 a 1) calificada.
function calcular(nodo, v) {
  if (nodo.i !== undefined) {
    const x = v[nodo.i];
    return typeof x === "number" ? { valor: x, cob: 1, hijos: [] } : { valor: null, cob: 0, hijos: [] };
  }
  const hs = nodo.h, tot = hs.reduce((s, c) => s + c.w, 0);
  const hijos = hs.map(c => calcular(c, v));
  let cob = 0, pts = 0;
  hs.forEach((c, k) => {
    const p = tot > 0 ? c.w / tot : 1 / hs.length;
    cob += p * hijos[k].cob;
    pts += p * hijos[k].cob * (hijos[k].valor ?? 0);
  });
  return { valor: cob > 0 ? pts / cob : null, cob, hijos };
}

// Definitiva total: promedio ponderado de las hojas (cortes) según el % de cada hoja.
function calcularCurso(c, mats) {
  const cortes = c.cortes.map(k => {
    const m = mats.find(x => x.m === k.m);
    if (!m) return { valor: null, cob: 0 };
    if (typeof m.d === "number") return { valor: m.d, cob: 1 };
    const r = calcular({ h: c.estructuras[k.m] || [] }, m.v);
    return { valor: r.valor, cob: r.cob };
  });
  let cob = 0, pts = 0;
  c.cortes.forEach((k, j) => { const p = k.w / 100; cob += p * cortes[j].cob; pts += p * cortes[j].cob * (cortes[j].valor ?? 0); });
  return { valor: cob > 0 ? pts / cob : null, cob, cortes };
}
