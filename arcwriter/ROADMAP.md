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
| Búsqueda e importación por DOI, título o autor (Crossref) | Verificado contra el servicio real (diciembre de 2026) y con respuesta simulada |
| Citas con página, bibliografía, seis estilos CSL | Verificado (seis estilos en unitarias; APA e IEEE en navegador) |
| Alta manual, edición, etiquetas, notas, papelera, exportar | Implementado (exportar BibTeX verificado) |
| Versiones: automáticas, instantáneas, comparar, restaurar | Verificado |
| Biblioteca: subir, validar, leer PDF, buscar, resaltar, citar, copia ZIP, borrar | Verificado (PDF de prueba sencillos; no con PDF complejos) |
| Corcho, esquema, kanban, cronograma | Verificado |

### Pendiente de la fase 2
- Biblioteca: sin OCR para PDF escaneados, sin búsqueda en todos los PDF a la vez, sin vista de documentos de Office ni notebooks, sin carpetas (se usan etiquetas).
- Los metadatos de un PDF solo se proponen (DOI y Crossref, o título y autor del archivo); conversar con el documento es de la fase 3.
- Sincronización con Zotero (se puede importar su exportación BibTeX o CSL JSON).
- Estilos CSL propios; mapa mental; columnas configurables en kanban; dependencias en el cronograma.
- Fusionar duplicados (hoy solo se señalan y se omiten al importar).

## Fase 3: asistentes, contexto y conocimiento

| Funcionalidad | Estado |
|---|---|
| Clave solo en servidor, acceso autorizado, tope mensual, registro | Verificado |
| Perfiles de asistente, revisión previa del envío, fuentes, aceptar o rechazar | Verificado **con una API simulada**: falta probar con Claude real |
| Base de conocimiento | Verificado (crear desde el asistente; permisos) |

### Pendiente de la fase 3
- Prueba con la API real y evaluación de la calidad de las respuestas.
- RAG semántico con embeddings y pgvector (hoy: coincidencia de palabras). Requiere elegir un proveedor de embeddings.
- Otros proveedores (OpenAI, Google, modelos locales).
- Búsqueda de literatura en OpenAlex, Semantic Scholar, arXiv, Europe PMC, Unpaywall y Zotero.
- Conversación de varios turnos; contexto de varios proyectos; relaciones entre entradas de conocimiento.

## Fases siguientes y criterios de aceptación

| Fase | Contenido | Se acepta cuando |
|---|---|---|
| 4 | Python con Pyodide, datos, gráficos | Código aislado en un worker con límite de tiempo y sin red; resultados ligados al código que los produjo |
| 5 | Maquetación y exportación (PDF, DOCX, EPUB, LaTeX…) | Cada formato activado produce un archivo que abre en su herramienta, probado en CI |
| 6 | Colaboración (Yjs), endurecimiento, despliegue | Dos usuarios editan a la vez sin pérdida; auditoría de seguridad y accesibilidad |

No hay todavía nada de las fases 4 a 6, incluida la exportación a formatos editoriales.
