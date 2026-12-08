# 📚 Portal de notas

Los estudiantes consultan sus notas con su número de cédula. El docente carga un Excel.

## Publicarlo en GitHub (una sola vez)
1. Crea un repositorio **público** llamado `portal-notas`.
2. **Add file → Upload files**: arrastra todo el contenido de esta carpeta (incluida `lib`) y **Commit changes**.
3. **Settings → Pages**: *Deploy from a branch*, rama **main**, carpeta **/ (root)**, **Save**.
   - Estudiantes: `https://TU-USUARIO.github.io/portal-notas/`
   - Docente: `https://TU-USUARIO.github.io/portal-notas/docente.html`

## Actualizar notas o agregar estudiantes
1. Edita tu Excel completo (usa `plantilla_notas.xlsx` como base).
2. Abre `docente.html`, elige el Excel y pulsa **Generar datos.json**.
3. En GitHub: **Add file → Upload files**, sube `datos.json` y **Commit changes**.

⚠️ Nunca subas tu Excel con notas reales; solo `datos.json`.

## Formato del Excel
Cada hoja es una materia. Columnas fijas: `Cedula`, `Nombre`, `Clave` (opcional, recomendada).
Las notas se organizan con el signo `>` en el encabezado: **Corte > Categoría > Actividad**.

| Encabezado | Qué muestra |
|---|---|
| `1er corte (30%) > Taller (15%) > Taller 1` | Taller 1 dentro de «Promedio taller», dentro del 1er corte |
| `1er corte (30%) > Taller (15%) > Taller 2` | Taller 2 en el mismo desplegable |
| `1er corte (30%) > Quices (15%) > Quiz 1` | Quiz 1 en «Promedio quices» |
| `1er corte (30%) > Coevaluación (10%)` | Nota directa, sin desplegable |
| `1er corte (30%) > Parcial (60%)` | Nota directa |

Reglas:
- El porcentaje entre paréntesis es el peso **dentro de su grupo**. Los hermanos deben sumar 100% (los 3 cortes: 30+30+40; dentro de cada corte: 15+15+10+60).
- Las actividades de una categoría **sin porcentaje** (Taller 1, 2, 3) se promedian por igual.
- El porcentaje basta escribirlo en una columna del grupo; si lo repites, debe ser igual.
- Puedes tener 1, 2, 3 o más talleres por corte: solo agrega columnas.
- Celda vacía = nota pendiente. La definitiva se calcula con lo ya calificado y se indica cuánto falta.
- Encabezados simples como `Parcial 1 (30%)` también funcionan (sin cortes).
- Una columna `Definitiva` escrita a mano reemplaza el cálculo. Columnas como `Observaciones` se muestran como texto.

## Definitiva total con varias hojas (cortes)
Si cada hoja es un corte y el nombre lleva su porcentaje, por ejemplo `Primer Corte (30%)`, `Segundo Corte (30%)`, `Tercer Corte (40%)`,
el sitio calcula la **definitiva total** ponderando la nota de cada hoja. Los porcentajes de las hojas deben sumar 100%.
Cada estudiante debe tener la misma cédula y clave en todas las hojas. Si un corte aún no tiene notas, la definitiva se calcula con lo ya calificado.
Si las hojas **no** llevan porcentaje, cada hoja se trata como una materia independiente.

## Privacidad
Cada registro de `datos.json` está cifrado (AES-GCM, PBKDF2). Aun así el archivo es público: con solo la cédula, alguien con conocimientos técnicos podría probar números hasta descifrar notas. Usa una `Clave` aleatoria de al menos 8 caracteres por estudiante. Ley 1581 de 2012 (Colombia): consulta la política de tu institución.

## Datos de ejemplo
`datos.json` incluido es ficticio. Prueba con cédula `1000000001` y clave `Sol-4821-km`.
