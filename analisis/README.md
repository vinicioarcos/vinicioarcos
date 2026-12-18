# Análisis de la encuesta de demanda de economistas

Procesa las respuestas de `../encuesta_demanda_economistas_latacunga.md` y calcula la demanda potencial y efectiva.

## Archivos

| Archivo | Función |
|---|---|
| `esquema.py` | Columnas, etiquetas y rangos válidos de la base |
| `analisis_demanda.py` | Validación, indicadores, tablas, gráficos y resumen |
| `generar_datos_simulados.py` | Genera una base **simulada** para probar el flujo (no son datos reales) |

## Uso

```bash
pip install pandas numpy matplotlib
python3 generar_datos_simulados.py datos_simulados.csv 200 42
python3 analisis_demanda.py datos_simulados.csv resultados
```

Con datos reales, pase su CSV en lugar del simulado. La carpeta `resultados/` recibe las tablas en CSV, dos gráficos PNG y `resumen.md`.

## Formato de la base

Una fila por empresa. Columnas obligatorias: `A1_sector`, `A2_tamano`, `B1_frec` a `B7_frec` (0 a 3), `B1_quien` a `B7_quien` (códigos 1 a 7), `C1_1` a `C1_7` (1 a 5), `C2`, `C3`, `C4`, `C7` (texto con la etiqueta exacta de la encuesta). Opcional: `peso` (factor de expansión por estrato). El script se detiene con un mensaje si hay valores fuera de rango.

## Definiciones

- **Alta necesidad:** C1 de 4 o más en una función.
- **Demanda potencial:** C3 es "Sí, seguro" o "Tal vez", o hay alta necesidad en al menos dos funciones; y C4 distinto de "No lo incorporaría".
- **Demanda efectiva:** demanda potencial y salario ofrecido (C7) de USD 900 o más.
- **Brecha por función:** alta necesidad y nadie la hace hoy (B_quien = 1).
- **Intervalos:** Wilson al 95 %, con tamaño efectivo de Kish cuando hay pesos. Si la muestra no es probabilística, son solo orientativos.

## Límites

- Los grupos con menos de 10 empresas se marcan como poco confiables.
- La demanda declarada no es demanda observada: confirmar con vacantes y entrevistas.
- Las etiquetas de C3, C4 y C7 deben coincidir exactamente con las de `esquema.py`.

## Matriz productiva y demanda de profesionales

`matriz_productiva.py` analiza el VAB cantonal del Banco Central (14 actividades) y estima la demanda potencial de familias profesionales.

```bash
python3 matriz_productiva.py datos_bce resultados_matriz COTOPAXI
```

- **Datos:** `datos_bce/Can2018.xlsx`, `Can2019.xlsx` y `Can2020.xlsx` (BCE, miles de USD corrientes, sección Cuentas Cantonales). Se descargan de `https://contenido.bce.fin.ec/documentos/Estadisticas/SectorReal/CuentasProvinciales/Can2020.xlsx` (cambie el año).
- **Indicadores:** participación nacional, estructura productiva, cociente de localización (sin minas y canteras), índice de Krugman, HHI, peso por cantón y crecimiento nominal.
- **Demanda de profesionales:** usa `perfiles_por_sector.csv`, una matriz de pesos 0 a 3 entre 14 actividades y 14 familias profesionales. **Son hipótesis del autor, no datos.** Edite el CSV y vuelva a ejecutar para probar otros supuestos, o ajústelos con los resultados de la encuesta.
- **Sensibilidad:** `sensibilidad()` repite el cálculo 5.000 veces cambiando cada peso en ±1 punto (probabilidad de cambio de 50 % por celda, semilla fija) y clasifica cada familia como por encima, por debajo o incierta frente al país, con un umbral de 90 % de las simulaciones. Resultados en `sensibilidad.csv` y `sensibilidad_pesos.png`.
- **Provincia:** el tercer argumento permite analizar otra provincia (por ejemplo `TUNGURAHUA`).
- **Límite:** los datos más recientes a nivel cantonal son de 2020, año de pandemia.
