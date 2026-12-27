# Sistema de diseño

Referencia: la mesa de un corrector de pruebas. La interfaz es escritorio gris azulado; el manuscrito, papel.

## Color (variables en `src/app/globals.css`)
| Token | Claro | Sepia | Oscuro | Uso |
|---|---|---|---|---|
| desk | #e6eaed | #e6dac1 | #171c21 | marco y paneles |
| page | #ffffff | #f5ecd9 | #1f262d | manuscrito |
| ink | #17212b | #33291c | #dfe5ea | texto |
| muted | #52606d | #675840 | #9aa7b3 | texto secundario |
| accent | #1d4f8b | #25507d | #8ab8ee | acción y selección |
| danger | #a82a26 | #96271f | #f28b83 | solo alertas y revisión |

## Tipografía
Inter (interfaz, 13,5 px) y Source Serif 4 (manuscrito, 18 px, 68 caracteres por línea). Alojadas con la aplicación.

## Elementos propios
- **Lomo**: franja bajo la barra superior; cada capítulo ocupa según su meta y se llena con lo escrito.
- **Marcas de estado**: círculo que se llena según avanza el estado editorial.

## Principios
Sin tarjetas decorativas ni sombras salvo en capas flotantes. El movimiento solo responde a una acción. Estados vacíos que indican qué hacer. Foco visible siempre.
