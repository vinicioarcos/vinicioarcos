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
