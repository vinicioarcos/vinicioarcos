# Seguridad

## Implementado
- RLS en todas las tablas; anónimos sin permisos. Probado con dos usuarios reales (`tests/integration`).
- Padres restringidos al mismo proyecto y ciclos bloqueados en la base de datos.
- Contenido renderizado a través del esquema de ProseMirror, sin HTML arbitrario. KaTeX con `trust: false`.
- Enlaces limitados a http, https y mailto. Imágenes de mapa de bits de hasta 2 MB.
- Importación validada con zod (tamaño, forma y jerarquía).
- CSP y cabeceras básicas. La clave `service_role` no se usa.

- El HTML de la bibliografía se reconstruye con una lista de etiquetas permitidas. Las referencias importadas se validan en forma.
- La única conexión externa nueva es `api.crossref.org`, y solo cuando el usuario busca. Se envía la consulta, no el manuscrito.

- Archivos: lista cerrada de tipos, 20 MB, firma del PDF comprobada. El tipo MIME se decide por la extensión y la vista previa de texto no interpreta HTML.
- PDF.js 6 (las versiones 5.6 a 6.1 permiten ejecutar código con un PDF malicioso, GHSA-hq66-cqwq-w95j). La CSP admite `wasm-unsafe-eval` para sus decodificadores.
- Las copias ZIP limitan el tamaño descomprimido y validan cada archivo.
- No hay antivirus: descargar un archivo de oficina subido por otra persona tiene el riesgo habitual.

- IA: la credencial solo existe en el servidor. `/api/ai` exige origen propio y, con Supabase, sesión válida y correo autorizado. Sin Supabase necesita `AI_ALLOW_LOCAL=true`: **no lo actives en un servidor público**, cualquiera podría gastar tu clave.
- El manuscrito solo sale hacia Anthropic al pulsar «Enviar a Claude», después de ver los fragmentos.
- El texto de PDF y fuentes no es de fiar (puede contener instrucciones). El modelo no tiene herramientas, su salida se muestra como texto plano y nada se aplica sin tu aprobación.
- El tope de gasto usa estimaciones y una petición simultánea por usuario y por instancia; el límite firme es el de la consola de Anthropic.
- Python: corre en un worker dentro de un marco `sandbox="allow-scripts"` (origen opaco, sin IndexedDB, cookies ni sesión) con una CSP que solo permite descargar `/pyodide/`. Cada ejecución usa un marco nuevo. Probado: no alcanza `/api`, otras rutas, sitios externos ni IndexedDB.
- `/pyodide/` responde con `Access-Control-Allow-Origin: *` porque el marco aislado no tiene origen; son archivos públicos.
- Los resultados se muestran como texto; los gráficos solo se admiten como PNG en base64. Un proyecto importado puede traer resultados falsos: la huella detecta cambios, no es una firma.
- El código ve los archivos de la biblioteca cuyo nombre menciona. No puede enviarlos fuera.
- Publicación: todo el texto se escapa según el formato; los enlaces se limitan a http, https y mailto; la vista de impresión es un marco sin scripts.
- LaTeX: se descartan las ecuaciones con órdenes que leen, escriben o redefinen (`\input`, `\write`, `\csname`…). Es una lista de bloqueo, no una garantía: compila con `-no-shell-escape` y revisa proyectos ajenos.

## Riesgos abiertos
- El código puede agotar la memoria de la pestaña; no hay límite propio.
- La CSP permite `script-src 'unsafe-inline'`; endurecerla exige nonces y render dinámico.
- El token de sesión y los borradores viven en `localStorage`. En equipos compartidos, cierra sesión y borra los datos del navegador.
- El modo local no cifra nada.
- El límite de peticiones es el de Supabase Auth; no hay uno propio.
- En producción activa la confirmación por correo: el stack local la tiene desactivada.
- Sin registro de eventos ni eliminación de cuenta desde la interfaz.
- No hay revisión de seguridad independiente.
