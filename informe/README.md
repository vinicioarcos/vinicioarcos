# Informe final en Word

`informe_final_economistas_cotopaxi.docx` es la plantilla actual: contexto verificado y marcadores amarillos **[PENDIENTE]** donde faltan los resultados de campo y los datos del autor.

## Regenerar con resultados reales

```bash
cd ../analisis
python3 analisis_demanda.py datos_reales.csv resultados   # crea resultados/resumen.json y los gráficos
cd ../informe
node generar_informe.js ../analisis/resultados informe_final_economistas_cotopaxi.docx
```

Con `resumen.json` presente, el informe llena solas las secciones de resumen, resultados (tablas y gráficos) y una lectura preliminar de la discusión. Quedan en amarillo la síntesis de entrevistas y vacantes, la conclusión final y los datos del autor.

Si la base viene de `generar_datos_simulados.py`, el informe lo advierte en la portada. No use un informe con esa marca para sacar conclusiones.

Requiere Node.js y el paquete `docx` (`npm install docx`).

## Informe de matriz productiva

`informe_matriz_productiva_cotopaxi.docx` se genera con los resultados de `analisis/matriz_productiva.py`:

```bash
node generar_informe_matriz.js ../analisis/resultados_matriz informe_matriz_productiva_cotopaxi.docx
```

Las cifras se leen de `resumen_matriz.json`; si cambia los datos o la matriz de perfiles, vuelva a ejecutar el análisis y luego el generador.

Desde esta versión el informe de matriz productiva también lee `analisis/resultados_enemdu/` y `analisis/resultados_demanda/`. El orden es: `matriz_productiva.py`, `enemdu_ocupaciones.py`, `demanda_combinada.py` y luego `generar_informe_matriz.js`.
