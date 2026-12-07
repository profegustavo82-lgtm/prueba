# 📚 Portal de notas

Los estudiantes consultan sus notas con su número de cédula. El docente carga un Excel.

## Publicarlo en GitHub (una sola vez)
1. Crea una cuenta en github.com y un repositorio **público** llamado `portal-notas`.
2. En el repositorio: **Add file → Upload files**. Arrastra todo el contenido de esta carpeta (incluida `lib`) y pulsa **Commit changes**.
3. Ve a **Settings → Pages**. En *Source* elige **Deploy from a branch**, rama **main**, carpeta **/ (root)**, y **Save**.
4. En unos minutos tendrás:
   - Estudiantes: `https://TU-USUARIO.github.io/portal-notas/`
   - Docente: `https://TU-USUARIO.github.io/portal-notas/docente.html`

## Actualizar notas
1. Llena tu Excel (usa `plantilla_notas.xlsx` como base).
2. Abre `docente.html`, elige el Excel y pulsa **Generar datos.json**.
3. En GitHub: **Add file → Upload files**, sube el nuevo `datos.json` y **Commit changes**.

⚠️ **Nunca subas tu Excel con notas reales a GitHub.** Solo `datos.json`.

## Formato del Excel
| Cedula | Nombre | Clave | Parcial 1 (30%) | Parcial 2 (30%) | Examen final (40%) | Observaciones |
|---|---|---|---|---|---|---|

- Cada hoja es una materia o curso.
- `Clave` es opcional (recomendada). Usa la misma en todas las hojas.
- El porcentaje entre paréntesis es el peso. Sin porcentajes se calcula un promedio simple.
- Una columna llamada `Definitiva` o `Nota final` se muestra como nota principal.
- Deja vacía la celda de una nota pendiente.

## Privacidad
Cada registro de `datos.json` está cifrado (AES-GCM, llave derivada con PBKDF2). Aun así, el archivo es público:
**si se usa solo la cédula, alguien con conocimientos técnicos puede probar números hasta descifrar notas**, y quien conozca la cédula de un compañero puede ver las suyas.
Por eso conviene usar una `Clave` aleatoria de al menos 8 caracteres por estudiante.
Cambiar `datos.json` no borra las versiones anteriores del historial del repositorio.
En Colombia aplica la Ley 1581 de 2012 de protección de datos: consulta la política de tu institución.

## Datos de ejemplo
El `datos.json` incluido tiene estudiantes ficticios. Prueba con cédula `1000000001` y clave `Sol-4821-km`.
