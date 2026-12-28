# Arquitectura

```
Navegador
  components (React, TipTap)
      │
  domain (árbol, conteo, copias)      autosave ── borrador en localStorage
      │                                  │
  Repository ────────────────────────────┘
      ├── local     → IndexedDB (Dexie)
      └── supabase  → PostgREST + Auth → PostgreSQL con RLS
```

## Decisiones
| Decisión | Motivo |
|---|---|
| El cliente habla con Supabase; no hay rutas de API propias | La autorización vive en PostgreSQL (RLS). Las fases con secretos (IA, compilación) sí usarán rutas de servidor. |
| Sesión de `supabase-js` en el navegador, sin `@supabase/ssr` | No se renderiza contenido privado en el servidor. |
| Concurrencia optimista por `revision` en modo local; Yjs con Supabase | Sin cuentas no hay con quién combinar; con cuentas, dos personas editan a la vez. |
| Contenido como JSON de ProseMirror | Estructurado y validado por esquema; base para exportar. |
| TypeScript 5.9 y no 7.x | El 7 es la reescritura nativa, recién publicada; la compatibilidad con Next y las herramientas no está comprobada aquí. |
| KaTeX 0.18 y no 0.19 | Rango admitido por la extensión matemática de TipTap; 0.18.10 no tiene avisos en `npm audit`. |
| Componentes propios sobre Radix, sin la CLI de shadcn/ui | La red de desarrollo no llega a su registro. |
| Barras y calendario en CSS, sin ECharts | Bastan para estas métricas. ECharts queda pendiente para gráficos interactivos. |

## Citas y versiones
- Una cita es un nodo del documento con los identificadores de las referencias. No hay tabla `citations`: el texto es la única fuente de verdad sobre qué se cita y dónde.
- Las etiquetas y la bibliografía se calculan al vuelo sobre todo el manuscrito en orden de lectura (`src/citation/engine.ts`) con los CSL de `public/csl`.
- Antes del primer cambio de un texto, y como mucho cada 10 minutos, se guarda una versión automática. Restaurar guarda antes el texto actual.

## Asistente de IA
- El navegador reúne y ordena los fragmentos (`src/ai`); `/api/ai` autoriza, comprueba el presupuesto y retransmite la respuesta en NDJSON (`src/server/ai.ts`).
- Las fuentes viajan como documentos con citas activadas: la referencia a cada pasaje la da la API, no el texto generado.
- Las citas y ecuaciones de la selección viajan como marcas ⟦n⟧; si la propuesta las pierde, no se puede sustituir.

## Python reproducible
- `src/python/sandbox.ts` genera el documento aislado; `runner.ts` lo carga con `srcdoc`, le pasa código y archivos, y lo destruye al terminar. Se usa `srcdoc` porque Chrome impide a un marco aislado cargado por URL pedir recursos a localhost.
- El resultado es un nodo `codeOutput` del documento, justo debajo del bloque: viaja con las versiones y las copias sin tablas nuevas.

## Publicación
- `src/publish/book.ts` reúne el manuscrito una vez (citas, numeraciones, avisos) y cada formato tiene su escritor. Todo ocurre en el navegador: el manuscrito no sale del equipo.

## Edición simultánea
- Con Supabase todo documento se edita como un documento Yjs (`src/collab/session.ts`). Cada cambio es una fila de `collab_updates`; no hay servidor de colaboración que mantener.
- Realtime solo avisa; los cambios se leen por PostgREST, con una lectura periódica de respaldo. Lo no confirmado queda en una bandeja de salida en `localStorage`.
- `document_nodes.content` es una instantánea para buscar, contar, versionar y publicar.
- La estructura (árbol, títulos, metas) no usa Yjs: se refresca cada pocos segundos y gana la última escritura.
- Las filas no se compactan: la carga de un documento muy editado crecerá.

## Límites conocidos
- Cada versión guarda el contenido completo, imágenes incluidas; no hay poda. Vigila el tamaño de la base de datos y de las copias (importación limitada a 20 MB).
- Sin transacciones entre peticiones en modo Supabase: un movimiento que renumere varios hermanos puede quedar a medias si falla la red (no afecta al texto).
- `addWriting` suma leyendo y escribiendo; dos pestañas simultáneas pueden perder minutos de estadística.
- El proyecto se carga entero en memoria; pendiente medir con manuscritos muy grandes.
- Sin modo sin conexión en Supabase: el borrador local protege lo escrito, pero hay que reconectar.
