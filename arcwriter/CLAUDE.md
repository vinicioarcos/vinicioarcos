# Convenciones de ARCWriter Studio

## Comandos
`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`. Si tocas `src/publish`, también `npm run test:export`. Integración: ver README.
Todo debe pasar antes de dar algo por terminado.

## Estructura
- `src/domain`: lógica pura, sin React ni red. Toda regla nueva va aquí y lleva prueba.
- `src/data`: `Repository` y sus dos implementaciones (`local`, `supabase`). La UI no llama a Supabase para datos.
- `src/components`: interfaz. `src/demo`: libro de ejemplo.
- `supabase/migrations`: nunca edites una migración ya aplicada; añade otra.

## Reglas
- TypeScript estricto, sin `any`.
- La integridad del manuscrito manda: el contenido solo se escribe con `saveContent` y su revisión esperada.
- Un método nuevo de `Repository` se implementa en las dos variantes.
- Tabla nueva expuesta: RLS activado, políticas y prueba con un segundo usuario.
- Sin botones sin función. Los módulos no implementados no aparecen en la interfaz.
- Ninguna referencia, DOI o resultado inventado. Los datos sintéticos se rotulan como tales.
- Textos de interfaz en español, en frases normales, sin mayúsculas sostenidas.
- Cambios de IA (fase 3): siempre como propuesta que se acepta o rechaza.
