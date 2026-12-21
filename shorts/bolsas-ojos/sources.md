# Fuentes (revisar ANTES de generar la voz)

| # | Afirmación | Fuente | Enlace | Qué dice la fuente |
|---|---|---|---|---|
| 1 | La grasa detrás del párpado avanza cuando se debilitan las estructuras de soporte | Tear Trough Deformity (EyeWiki, AAO) | https://eyewiki.aao.org/Tear_Trough_Deformity | Bolsas/hinchazón pueden acompañar un surco lagrimal por prolapso de grasa por un tabique orbital débil y delgado |
| 2 | El tabique orbital sostiene la grasa y se adelgaza con la edad | EyeWiki + resumen de búsqueda | https://eyewiki.org/Tear_Trough_Deformity | Septum orbitario delgado y debilitado -> grasa empuja hacia adelante |
| 3 | Con la edad el globo ocular se hunde y la grasa se desplaza hacia adelante | EyeWiki | https://eyewiki.aao.org/Tear_Trough_Deformity | Descenso del globo en la órbita; la grasa infraorbitaria es empujada anteriormente |
| 4 | Descenso de mejilla con surco lagrimal es la causa más frecuente (52%), luego prolapso de grasa (48%), laxitud/sol (35%), líquido (32%); el prolapso y el surco son más comunes en hombres | What causes eyelid bags? Analysis of 114 consecutive patients | https://pubmed.ncbi.nlm.nih.gov/15809605/ | Un solo estudio de 114 pacientes; los porcentajes varían por persona |
| 5 | La grasa puede llenarse de agua; se nota más con retención (sal, dormir plano, poco sueño) | Scientific American | https://www.scientificamerican.com/article/why-do-bags-form-below-ou/ | "This fatty tissue can fill with water..." |
| 6 | Retención de líquidos al despertar o tras comida salada, y falta de sueño, empeoran las bolsas | Mayo Clinic | https://www.mayoclinic.org/health/bags-under-eyes/DS01151 | Edad, retención de líquidos (al despertar/tras comida salada) y falta de sueño |
| 7 | La piel del párpado es la más fina del cuerpo | Artículo de la industria cosmética (menos fiable) | https://www.cosmeticsandtoiletries.com/home/article/22922912/circadia-by-dr-pugliese-essentials-for-radiant-youthful-eyes | Dice ~0.5 mm; otra fuente dice hasta 0.2 mm. Por eso el guion NO usa la cifra. PENDIENTE: buscar fuente médica |

## Pendientes
- Afirmación 7: falta una fuente médica para "la piel más fina del cuerpo". Si no aparece, se corta el verso 5.
- El orden "bulto -> surco" (verso 4) simplifica: según el estudio la mejilla que baja es la causa principal. Revisar si se quiere reordenar.

## Estado de la voz
- Voz: Piper es_MX-claude-high, 52.3 s. words.json alineado con faster-whisper small (138 palabras, texto del guion). Whisper entendió mal 4 palabras (tabique, orbital, cede, y): escuchar esos puntos.

## Estado del render
- Composición Remotion en `remotion/` (three.js, 1440x2560, 30 fps, 51.6 s). Audio: voz + música + efectos, generados con `audio/mix.py` (síntesis con numpy, sin grabaciones).
- Render con `--concurrency=1`: con varias pestañas en paralelo (swangle, sin GPU) salen fotogramas corruptos.
- Cierre cambiado a "Alerta, tienes bolsas bajo los ojos": la última frase se sintetizó aparte y se unió a la voz anterior en el segundo 48,64 (words.json de esa frase alineado con Whisper).
