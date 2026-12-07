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
