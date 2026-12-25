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
- Colores de apoyo (naranja oscuro, grafito, gris): no estaban en el encargo.
- Disponibilidad del nombre y del logo como marca (OEPM / EUIPO): no comprobada.

## Conceptos de logo

`propuestas/comparativa.png` recoge los cuatro conceptos estudiados. **El elegido es el D (monograma).**
Se regenera con `python propuestas.py`.
