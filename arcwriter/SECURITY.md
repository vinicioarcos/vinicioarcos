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

## Riesgos abiertos
- La CSP permite `script-src 'unsafe-inline'`; endurecerla exige nonces y render dinámico.
- El token de sesión y los borradores viven en `localStorage`. En equipos compartidos, cierra sesión y borra los datos del navegador.
- El modo local no cifra nada.
- El límite de peticiones es el de Supabase Auth; no hay uno propio.
- En producción activa la confirmación por correo: el stack local la tiene desactivada.
- Sin registro de eventos ni eliminación de cuenta desde la interfaz.
- No hay revisión de seguridad independiente.
