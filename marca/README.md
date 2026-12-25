# Imagen corporativa de ARCDATA, SL

| Archivo | Uso |
|---|---|
| `manual_marca_arcdata.pdf` | Manual de identidad (10 páginas) |
| `logos/` | Logotipo horizontal, vertical y símbolo, en SVG y PNG transparente |
| `tokens.css` | Colores y fuente para la web |
| `arcdata.mplstyle` | Estilo de gráficos: `plt.style.use("arcdata.mplstyle")` |
| `generar_marca.py` | Regenera todo lo anterior |

```bash
pip install fonttools playwright
```

```bash
python generar_marca.py
```

Requiere la familia Lato instalada (`LATO_DIR` indica otra carpeta) y Chromium
(`playwright install chromium`).

## Pendiente de validar

- Actividad de la empresa y lema: propuestos a partir del nombre.
- Colores de apoyo (azul oscuro, grafito, gris): no estaban en el encargo.
- Disponibilidad del nombre y del logo como marca (OEPM / EUIPO): no comprobada.

## Conceptos de logo en estudio

`propuestas/comparativa.png` compara el logo actual (A) con tres alternativas (B, C y D).
Se regenera con `python propuestas.py`. El manual sigue usando el concepto A.
