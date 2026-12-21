# Pulso Territorial (ARCDATA)

Informe económico mensual por cantón de Ecuador. Cifras calculadas en Python con datos oficiales; la IA solo redacta a partir de cifras ya verificadas. Plan de negocio: https://claude.ai/artifact/2BkNyTNogWSwicVowwDho2

## Uso
```bash
pip install -r requirements.txt
python generar_informe.py --muestra Latacunga     # prueba con datos SIMULADOS
python generar_informe.py --csv sri.csv Latacunga # datos reales (anio,mes,canton,ciiu,ventas_usd)
python -m pytest tests
```
## Estado del MVP
- [x] Esqueleto: DuckDB, indicadores, pronóstico Holt-Winters, alertas, informe HTML, verificador de cifras
- [ ] Descarga real de ventas del SRI (formato por confirmar)
- [ ] REEM, IPC y tasas del BCE
- [ ] PDF con marca ARCDATA, panel Streamlit, automatización
