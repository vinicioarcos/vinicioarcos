# Imagen corporativa de ARCDATA (Ecuador)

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

- Lema «Evidencia que se usa»: propuesto.
- La web www.arcdata.app usa otros colores y logotipo: falta unificar.
  `logos/favicon.svg` sirve como icono de pestaña.
- Colores de apoyo (naranja oscuro, grafito, gris): no estaban en el encargo.
- Nombre como marca en Ecuador: pendiente la búsqueda fonética del SENADI.
  Hay una marca ARCDATA vigente en República Checa (clases 9, 35 y 42).
- Logo como marca: no comprobado.

## Conceptos de logo

`propuestas/comparativa.png` recoge los cuatro conceptos estudiados. **El elegido es el D (monograma).**
Se regenera con `python propuestas.py`.
