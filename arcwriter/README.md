# ARCWriter Studio

Entorno de escritura académica y editorial. **Estado: las seis fases con su núcleo implementado, todas con pendientes.** Lo que está y lo que falta se detalla en [ROADMAP.md](ROADMAP.md).

## Qué hace hoy

- Proyectos con metadatos editoriales (14 tipos, autores con ORCID, ISBN, DOI, metas).
- Árbol del manuscrito: crear, renombrar, duplicar, anidar, arrastrar, papelera y restauración.
- Editor por bloques: títulos, listas, tablas, enlaces, imágenes, código, ecuaciones KaTeX, 13 bloques académicos y menú `/`.
- Autoguardado con borrador de recuperación y detección de conflictos.
- Métricas, búsqueda en el texto (Ctrl+K), temas claro, sepia y oscuro.
- Copia de seguridad del proyecto en JSON e importación.
- Referencias: importar BibTeX, RIS y CSL JSON, buscar en Crossref, duplicados, citadas y sin citar.
- Citas en el texto y bibliografía en APA 7, Chicago, Harvard, Vancouver, IEEE y MLA (citeproc-js).
- Versiones: automáticas, instantáneas, comparación y restauración.
- Planificación: corcho, esquema, kanban y cronograma.
- Biblioteca: archivos de hasta 20 MB, lector PDF con búsqueda, resaltados, notas y marcadores, citas textuales al manuscrito y enlaces web.
- Asistente de IA (Claude): 13 perfiles, contexto elegido por ti, fuentes citadas, aceptar o rechazar, y tope de gasto. Desactivado por defecto.
- Base de conocimiento.
- Python en el navegador (Pyodide), aislado y sin red: texto, tablas y gráficos guardados bajo el código que los produjo, con aviso si el código cambia.
- Ecuaciones en bloque numeradas.
- Proyectos compartidos con edición simultánea (con Supabase).
- Publicación del libro en PDF (impresión), Word, EPUB y LaTeX, con portada, contenido, bibliografía y avisos de lo que conviene revisar.
- Libro de demostración de econometría con datos sintéticos.

## Instalación

Requiere Node 20.19 o superior.

```bash
npm install
```

```bash
npm run dev
```

Abre <http://localhost:3000>. Sin configuración funciona en **modo local**: sin cuentas y con los datos solo en ese navegador.

## Ejecutar Python

En un bloque de código Python, pulsa **Ejecutar** o Ctrl+Intro. La biblioteca estándar funciona sin más. Para NumPy, pandas, Matplotlib, SciPy y statsmodels, descárgalas una vez (unos 40 MB, con verificación de huella):

```bash
npm run python:paquetes
```

- Para leer datos, sube el CSV, TSV, TXT o JSON a la Biblioteca y ábrelo por su nombre exacto: `pd.read_csv("ventas.csv")`.
- Cada ejecución empieza de cero: un bloque no ve las variables de otro.
- El código no tiene red. El límite es de 30 segundos una vez cargado Python.
- El resultado indica la huella del código y de los archivos usados. El aviso de «código cambiado» compara solo el código: si cambias un archivo de datos, vuelve a ejecutar.
- En Vercel, usa como *Build Command* `npm run python:paquetes && npm run build`.

## Publicar el libro

Botón **Publicar el libro** (o Ctrl+K).

| Formato | Cómo usarlo | Ten en cuenta |
|---|---|---|
| PDF | Se abre el diálogo de impresión: elige «Guardar como PDF» | Los números de página requieren Chrome o Edge recientes; en «Más ajustes», desactiva encabezados del navegador |
| Word | Ecuaciones nativas y editables, estilos de título | El índice es una lista sin números de página |
| EPUB | Ecuaciones en MathML | Algunos lectores antiguos no muestran MathML |
| LaTeX | Descomprime y ejecuta `xelatex main.tex` dos veces (en Overleaf, compilador XeLaTeX) | `fvextra` parte las líneas largas de código; viene en TeX Live completo |

Revisa el código LaTeX antes de compilar un proyecto que te haya enviado otra persona.

## Con Supabase (cuentas y base de datos)

Local (requiere Docker):

```bash
npx supabase start
```

Copia `.env.example` a `.env.local` y pon la URL y la clave anónima que muestra `npx supabase status`.

En un proyecto alojado en supabase.com:

```bash
npx supabase link
```

```bash
npx supabase db push
```

## Despliegue en Vercel

Sin Supabase se publica en modo local: cada visitante guarda sus libros en su propio navegador. Para cuentas y colaboración necesitas un proyecto de Supabase.

1. En supabase.com crea un proyecto y aplica las migraciones:

```bash
npx supabase link
```

```bash
npx supabase db push
```

2. En Vercel importa el repositorio y elige `arcwriter` como **Root Directory** (`vercel.json` ya define la compilación, incluidas las librerías de Python).
3. Antes de compilar, añade `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (la política de seguridad se genera con ellas). Nunca pongas la clave `service_role`.
4. En Supabase, Authentication: pon la URL de producción como *Site URL* y **activa la confirmación por correo** (compartir un proyecto depende de ella).
5. No actives `AI_ALLOW_LOCAL` en un servidor público.

Desplegado el 29-12-2026 en https://arcwriter.vercel.app (Supabase y Vercel, con las variables del paso 3). La compilación terminó sin errores y la página responde con la política de seguridad de ese proyecto. **Probado en producción:** registro, confirmación por correo, inicio de sesión, guardado de texto y ejecución de Python (según quien la usa). **Sin probar en producción:** edición simultánea entre dos personas.

El correo incluido en Supabase solo llega a los miembros de tu organización y tiene un límite bajo; para que se registren otras personas configura un SMTP propio en Authentication.

## Trabajar entre varias personas

Con Supabase, el botón **Compartir** da acceso a una cuenta ya registrada, como coautor o editor. El texto se edita a la vez y lo escrito sin conexión se envía al volver. Los cambios de estructura (capítulos, títulos, estados) llegan en unos segundos; si dos personas cambian el mismo título, queda el último.

## Pruebas

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run test:e2e
```

Los formatos de publicación se prueban abriéndolos con sus herramientas. Necesita XeLaTeX, LibreOffice (writer y math), `pdftotext`, Java y EPUBCheck:

```bash
EPUBCHECK_JAR=/ruta/epubcheck.jar npm run test:export
```

La prueba contra Crossref consulta el servicio real y por eso es opcional:

```bash
CROSSREF_LIVE=1 npx vitest run tests/integration/crossref.test.ts
```

Las pruebas contra Supabase necesitan el stack local:

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<clave> npm run test:integration
```

```bash
E2E_SUPABASE=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=<clave> npm run test:e2e
```

Sin esas variables, las pruebas de integración se **omiten** (no cuentan como aprobadas).

## Demostración

`src/demo/datos.json` se regenera con `python scripts/generar_demo.py` (requiere numpy y matplotlib).

## Asistente de IA

Se configura en el servidor (`.env.local`, nunca con `NEXT_PUBLIC_`):

```
AI_ENABLED=true
AI_MONTHLY_BUDGET_USD=10
AI_ALLOW_LOCAL=true          # sin Supabase, solo en tu propio computador
AI_ALLOWED_EMAILS=           # con Supabase: quién puede gastar
```

La credencial de Anthropic se obtiene de una cuenta de Claude Console (distinta de claude.ai y con pago por uso):

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Con `AI_ALLOW_LOCAL=true`, arranca el servidor solo para tu equipo, o cualquiera de tu red podría gastar tu clave:

```bash
npm run dev -- -H 127.0.0.1
```

Con Supabase, mantén activada la confirmación de correo y crea tu cuenta antes de añadirla a `AI_ALLOWED_EMAILS`. Pon además un límite de gasto en la consola de Anthropic: el de la app es una estimación. El modelo por defecto, Claude Opus 5.6, requiere que la organización tenga retención de datos de 30 días.

## Atribuciones y licencias

- Python: [Pyodide](https://pyodide.org), MPL-2.0; cada paquete descargado conserva su propia licencia.
- Word: [docx](https://docx.js.org), MIT.
- Lector PDF: [PDF.js](https://mozilla.github.io/pdf.js/), Apache-2.0. ZIP: fflate, MIT.
- Citas: [citeproc-js](https://github.com/Juris-M/citeproc-js), © Frank Bennett, con licencia CPAL-1.0 o AGPL-1.0. Ambas imponen obligaciones (CPAL exige atribución visible, que la app muestra bajo la bibliografía). Revísalas antes de distribuir o comercializar.
- Estilos y locales de `public/csl/`: [Citation Style Language](https://citationstyles.org), CC BY-SA 3.0.
