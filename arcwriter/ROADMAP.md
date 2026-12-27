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

## Fase 2: planificación, referencias y versiones

| Funcionalidad | Estado |
|---|---|
| Importar BibTeX, RIS, CSL JSON; duplicados | Verificado |
| Búsqueda e importación por DOI, título o autor (Crossref) | Verificado **solo con respuesta simulada**: falta probar contra el servicio real |
| Citas con página, bibliografía, seis estilos CSL | Verificado (seis estilos en unitarias; APA e IEEE en navegador) |
| Alta manual, edición, etiquetas, notas, papelera, exportar | Implementado (exportar BibTeX verificado) |
| Versiones: automáticas, instantáneas, comparar, restaurar | Verificado |
| Corcho, esquema, kanban, cronograma | Verificado |

### Pendiente de la fase 2
- **Biblioteca de investigación**: archivos, lector PDF, anotaciones y Supabase Storage.
- Adjuntar PDF y extraer metadatos; sincronización con Zotero (se puede importar su exportación BibTeX o CSL JSON).
- Estilos CSL propios; mapa mental; columnas configurables en kanban; dependencias en el cronograma.
- Fusionar duplicados (hoy solo se señalan y se omiten al importar).

## Fases siguientes y criterios de aceptación

| Fase | Contenido | Se acepta cuando |
|---|---|---|
| 3 | Asistentes IA, RAG con pgvector, base de conocimiento | Claves solo en servidor; cada propuesta se acepta o rechaza; respuestas con fuentes; límite de gasto |
| 4 | Python con Pyodide, datos, gráficos | Código aislado en un worker con límite de tiempo y sin red; resultados ligados al código que los produjo |
| 5 | Maquetación y exportación (PDF, DOCX, EPUB, LaTeX…) | Cada formato activado produce un archivo que abre en su herramienta, probado en CI |
| 6 | Colaboración (Yjs), endurecimiento, despliegue | Dos usuarios editan a la vez sin pérdida; auditoría de seguridad y accesibilidad |

No hay todavía nada de las fases 3 a 6, incluida la inteligencia artificial y la exportación a formatos editoriales.
