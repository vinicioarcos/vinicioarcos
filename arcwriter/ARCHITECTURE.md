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
| Concurrencia optimista por `revision` | Evita sobrescrituras silenciosas sin Yjs. Yjs llegará con la colaboración (fase 6). |
| Contenido como JSON de ProseMirror | Estructurado y validado por esquema; base para exportar. |
| TypeScript 5.9 y no 7.x | El 7 es la reescritura nativa, recién publicada; la compatibilidad con Next y las herramientas no está comprobada aquí. |
| KaTeX 0.18 y no 0.19 | Rango admitido por la extensión matemática de TipTap; 0.18.10 no tiene avisos en `npm audit`. |
| Componentes propios sobre Radix, sin la CLI de shadcn/ui | La red de desarrollo no llega a su registro. |
| Barras y calendario en CSS, sin ECharts | Bastan para estas métricas. ECharts entra en la fase 4. |

## Límites conocidos
- Sin transacciones entre peticiones en modo Supabase: un movimiento que renumere varios hermanos puede quedar a medias si falla la red (no afecta al texto).
- `addWriting` suma leyendo y escribiendo; dos pestañas simultáneas pueden perder minutos de estadística.
- El proyecto se carga entero en memoria; pendiente medir con manuscritos muy grandes.
- Sin modo sin conexión en Supabase: el borrador local protege lo escrito, pero hay que reconectar.
