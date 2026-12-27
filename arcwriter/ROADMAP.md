# Roadmap y registro de funcionalidades

"Verificado" significa cubierto por una prueba automatizada. "Implementado" significa que existe sin prueba propia.

## Fase 1: base de escritura

| Funcionalidad | Estado |
|---|---|
| Registro, inicio y cierre de sesión (Supabase) | Verificado |
| Proyectos: crear, eliminar/restaurar, metadatos | Verificado crear; implementado el resto |
| Árbol: renombrar, arrastrar, anidar, duplicar, papelera | Verificado |
| Autoguardado, recuperación y conflictos | Verificado |
| Persistencia local y en Supabase con RLS | Verificado |
| Bloques académicos, ecuaciones, menú `/` | Verificado |
| Tablas, listas, enlaces, imágenes, código | Implementado (la demo valida el esquema) |
| Búsqueda en el texto, métricas | Verificado |
| Copia JSON e importación | Verificado |
| Temas, atajos, modo sin distracciones, paneles | Implementado |

## Pendiente dentro del alcance de la fase 1
- Notas al pie y finales, referencias cruzadas, figuras y tablas numeradas automáticamente.
- Comentarios, control de cambios, marcadores, buscar y reemplazar, edición Markdown, vista dividida.
- Menús contextuales con clic derecho; navegación del árbol con flechas.
- Recuperación de contraseña. Interfaz en inglés. Auditoría WCAG 2.2 AA (no realizada).
- Despliegue real en Vercel (documentado, sin probar).

## Fases siguientes y criterios de aceptación

| Fase | Contenido | Se acepta cuando |
|---|---|---|
| 2 | Corkboard, outliner, kanban, biblioteca, referencias CSL, versiones | Importar BibTeX, citar desde el editor y generar bibliografía APA 7 con un procesador CSL; comparar y restaurar una versión |
| 3 | Asistentes IA, RAG con pgvector, base de conocimiento | Claves solo en servidor; cada propuesta se acepta o rechaza; respuestas con fuentes; límite de gasto |
| 4 | Python con Pyodide, datos, gráficos | Código aislado en un worker con límite de tiempo y sin red; resultados ligados al código que los produjo |
| 5 | Maquetación y exportación (PDF, DOCX, EPUB, LaTeX…) | Cada formato activado produce un archivo que abre en su herramienta, probado en CI |
| 6 | Colaboración (Yjs), endurecimiento, despliegue | Dos usuarios editan a la vez sin pérdida; auditoría de seguridad y accesibilidad |

No hay todavía nada de las fases 2 a 6, incluida la inteligencia artificial y la exportación a formatos editoriales.
