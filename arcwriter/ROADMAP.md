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
- Recuperación de contraseña. Interfaz en inglés.
- Despliegue real en Vercel (hecho después, en la fase 6).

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
| Perfiles de asistente, revisión previa del envío, fuentes, aceptar o rechazar | Verificado con una API simulada; una primera respuesta de Claude real confirmada a mano (diciembre de 2026) |
| Base de conocimiento | Verificado (crear desde el asistente; permisos) |

### Pendiente de la fase 3
- Comprobar con la API real las fuentes, el aceptar o rechazar y el coste; evaluar la calidad de las respuestas.
- RAG semántico con embeddings y pgvector (hoy: coincidencia de palabras). Requiere elegir un proveedor de embeddings.
- Otros proveedores (OpenAI, Google, modelos locales).
- Búsqueda de literatura en OpenAlex, Semantic Scholar, arXiv, Europe PMC, Unpaywall y Zotero.
- Conversación de varios turnos; contexto de varios proyectos; relaciones entre entradas de conocimiento.

## Fase 4: programación, datos y contenido reproducible

| Funcionalidad | Estado |
|---|---|
| Python aislado en un worker, sin red ni acceso a los datos de la app, detener y límite de tiempo | Verificado (detener; el vencimiento de los 30 s no tiene prueba propia) |
| Resultados ligados al código, aviso si cambia, datos de la biblioteca | Verificado |
| Tablas de pandas, statsmodels y gráficos de Matplotlib | Verificado (la prueba se omite si no se descargaron las librerías) |
| Ecuaciones en bloque numeradas | Implementado |

### Pendiente de la fase 4
- R, Julia y Stata: solo se editan.
- Ejecutar todo el manuscrito de una vez, o compartir variables entre bloques.
- Referencias cruzadas a ecuaciones, figuras y tablas; pies de figura.
- Gráficos interactivos (ECharts); Excel (`openpyxl`); paquetes adicionales desde la interfaz.
- Avisar cuando cambia un archivo de datos (hoy solo se registra su huella).
- Límite de memoria para el código (hoy solo de tiempo).

## Fase 5: maquetación y publicación

| Funcionalidad | Estado |
|---|---|
| LaTeX (compila con XeLaTeX), EPUB (pasa EPUBCheck), Word (abre en LibreOffice), PDF por impresión (Chromium) | Verificado con un libro de prueba; también en CI |
| Portada, contenido, bibliografía, numeración, figuras, tablas, resultados de código | Verificado |
| Tamaño de página y de letra; avisos antes de entregar | Implementado |

### Pendiente de la fase 5
- Word no se ha probado en Microsoft Word, solo en LibreOffice.
- Plantillas editoriales, portada con imagen, encabezados propios, índice con números de página en Word y PDF.
- Notas al pie, índice analítico, glosario, referencias cruzadas.
- PDF directo sin diálogo de impresión; HTML, Markdown y JATS.
- En Word, las ecuaciones alineadas quedan centradas sin alinear; las celdas combinadas en vertical no se respetan en LaTeX.

## Fase 6: colaboración, seguridad y despliegue

| Funcionalidad | Estado |
|---|---|
| Compartir como coautor o editor, quitar acceso | Verificado |
| Edición simultánea y trabajo sin conexión | Verificado con dos navegadores contra Supabase local |
| Revisión de seguridad por un agente independiente y correcciones | Hecha; riesgos abiertos en SECURITY.md |
| Accesibilidad: reglas automáticas de axe en tres temas y uso a 320 px | Verificado |
| Despliegue en Vercel con Supabase | Desplegado; registro y guardado probados; **sin probar en producción** la colaboración ni Python |

### Pendiente de la fase 6
- Desplegar y probar en producción.
- Cursores y presencia de otras personas; comentarios y control de cambios.
- Roles de revisor y lector en la interfaz (existen en la base, pero el editor no tiene modo de solo lectura).
- Compactar `collab_updates`; invitaciones con aceptación.
- Accesibilidad: revisión manual con lector de pantalla y teclado (axe no la sustituye); mover por teclado en el árbol usa el menú, no arrastre.
- Rendimiento: medido el tamaño de descarga (unos 370 KB de JavaScript comprimido al entrar, 830 KB con el editor abierto); sin medir con manuscritos muy grandes.
