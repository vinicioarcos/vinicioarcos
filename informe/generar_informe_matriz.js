// Informe: matriz productiva de Cotopaxi y demanda de profesionales.
// Uso: node generar_informe_matriz.js [carpeta_resultados_matriz] [salida.docx]
// Lee resumen_matriz.json y los gráficos que crea analisis/matriz_productiva.py.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType,
  ShadingType, LevelFormat, PageNumber, PageBreak,
} = require("docx");

const dirRes = process.argv[2] || path.join(__dirname, "..", "analisis", "resultados_matriz");
const salida = process.argv[3] || path.join(__dirname, "informe_matriz_productiva_cotopaxi.docx");
const R = JSON.parse(fs.readFileSync(path.join(dirRes, "resumen_matriz.json"), "utf-8"));

const FUENTE = "Calibri", AZUL = "1F4E79", ANCHO = 9026;
const pct = (x, d = 1) => `${(100 * x).toFixed(d).replace(".", ",")} %`;
const n2 = (x, d = 2) => x.toFixed(d).replace(".", ",");
const miles = (x) => Math.round(x).toLocaleString("es-EC");

const run = (t, o = {}) => new TextRun({ text: t, font: FUENTE, ...o });
const pend = (t) => run(`[PENDIENTE: ${t}]`, { shading: { type: ShadingType.CLEAR, fill: "FFF200", color: "auto" }, bold: true });
const p = (...h) => new Paragraph({ spacing: { after: 120, line: 276 }, alignment: AlignmentType.JUSTIFIED,
  children: h.map((x) => (typeof x === "string" ? run(x) : x)) });
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [run(t)] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t)] });
const bullet = (...h) => new Paragraph({ numbering: { reference: "viñetas", level: 0 }, spacing: { after: 60 },
  children: h.map((x) => (typeof x === "string" ? run(x) : x)) });
const pie = (t) => new Paragraph({ spacing: { before: 60, after: 200 }, children: [run(t, { italics: true, size: 18, color: "595959" })] });
const salto = () => new Paragraph({ children: [new PageBreak()] });

const borde = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde };
const celda = (t, w, { cab = false, alin = AlignmentType.LEFT } = {}) => new TableCell({
  width: { size: w, type: WidthType.DXA }, borders: bordes,
  shading: cab ? { fill: AZUL, type: ShadingType.CLEAR, color: "auto" } : undefined,
  margins: { top: 60, bottom: 60, left: 100, right: 100 },
  children: [new Paragraph({ alignment: alin, children: [run(String(t), { size: 20, bold: cab, color: cab ? "FFFFFF" : undefined })] })],
});
function tabla(cab, filas, w, num = []) {
  const al = (i) => (num.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT);
  return new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: w,
    rows: [
      new TableRow({ cantSplit: true, tableHeader: true, children: cab.map((c, i) => celda(c, w[i], { cab: true, alin: al(i) })) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, w[i], { alin: al(i) })) })),
    ],
  });
}
function imagen(nombre, alto = 387) {
  const ruta = path.join(dirRes, nombre);
  if (!fs.existsSync(ruta)) return p(pend(`insertar ${nombre}`));
  return new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: "png", data: fs.readFileSync(ruta),
    transformation: { width: 580, height: alto }, altText: { title: nombre, description: nombre, name: nombre } })] });
}

// ---------- datos derivados ----------
const S = Object.fromEntries(R.tabla_sectores.map((s) => [s.codigo, s]));
const C = R.tabla_crecimiento.reduce((a, c) => ((a[c.codigo] = c), a), {});
const serie = R.serie_anual;
const s0 = serie[0], s1 = serie[serie.length - 1];
const lat = R.tabla_cantones.find((c) => c.canton === "Latacunga");
const top3 = R.top3_sectores;
const agro = S["A"], manu = S["C-J"], prof = S["L-M-N"], apu = S["O"], tur = S["I"];
const demandaMap = Object.fromEntries(R.tabla_demanda.map((d) => [d.familia, d]));

// ---------- contenido ----------
const portada = [
  new Paragraph({ spacing: { before: 2400 }, children: [] }),
  new Paragraph({ spacing: { after: 240 }, children: [run("INFORME DE INVESTIGACIÓN", { size: 24, bold: true, color: "7F7F7F" })] }),
  new Paragraph({ heading: HeadingLevel.TITLE, children: [run("Matriz productiva de Cotopaxi y demanda de profesionales")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Autor: ", { bold: true }), pend("nombre y filiación")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Fecha: ", { bold: true }), run("diciembre de 2026")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Estado: ", { bold: true }), run("Borrador. Estructura productiva medida con datos del Banco Central (2018-2020); demanda de profesionales estimada con una matriz de hipótesis por validar.")] }),
  salto(),
];

const resumen = [
  h1("Resumen ejecutivo"),
  p(`Cotopaxi generó USD ${miles(R.vab_miles_usd / 1000)} millones de valor agregado bruto en ${R.anio}, el ${pct(R.participacion_pais, 2)} del total nacional. Su economía es agrícola y de servicios, con poca manufactura y pocos servicios especializados, y está concentrada en Latacunga.`),
  bullet(run("Agricultura como eje. ", { bold: true }), `La agricultura, ganadería y pesca pesa ${pct(agro.peso_prov)} del VAB provincial, frente a ${pct(agro.peso_pais_sin_minas)} en el país: ${n2(agro.lq_sin_minas)} veces más especializada.`),
  bullet(run("Manufactura y servicios avanzados débiles. ", { bold: true }), `La manufactura pesa ${pct(manu.peso_prov)} (país: ${pct(manu.peso_pais_sin_minas)}), los servicios profesionales e inmobiliarios ${pct(prof.peso_prov)} (país: ${pct(prof.peso_pais_sin_minas)}) y la administración pública ${pct(apu.peso_prov)} (país: ${pct(apu.peso_pais_sin_minas)}).`),
  bullet(run("Concentración territorial. ", { bold: true }), `Latacunga aporta el ${pct(lat.peso_provincial)} del VAB provincial; Salcedo y La Maná siguen con ${pct(R.tabla_cantones[1].peso_provincial)} y ${pct(R.tabla_cantones[2].peso_provincial)}.`),
  bullet(run("Dependencia creciente. ", { bold: true }), `Entre ${R.crecimiento.anio0} y ${R.crecimiento.anio1}, mientras el VAB provincial cayó ${pct(-R.crecimiento.var_prov_total)}, la agricultura creció ${pct(C["A"].var_prov)}. El índice de concentración sectorial (HHI) subió de ${n2(s0.hhi_prov, 3)} a ${n2(s1.hhi_prov, 3)}.`),
  bullet(run("Mercado laboral. ", { bold: true }), "En 2025 el empleo adecuado fue 25,7 % de la población económicamente activa, contra 37,1 % nacional; el 63,1 % de las personas con empleo trabajaba en el sector informal y el desempleo fue de 2,1 %."),
  bullet(run("Demanda de profesionales (hipótesis). ", { bold: true }), `Según la matriz sector-perfil, la estructura productiva favorece relativamente a veterinaria y zootecnia (${n2(demandaMap["Veterinaria y zootecnia"].razon_prov_pais)} veces la intensidad nacional), agronomía y agroindustria (${n2(demandaMap["Agronomía y agroindustria"].razon_prov_pais)}) y ambiente (${n2(demandaMap["Ambiente y minería"].razon_prov_pais)}), y menos a derecho y administración pública (${n2(demandaMap["Derecho y administración pública"].razon_prov_pais)}) y turismo (${n2(demandaMap["Turismo y hotelería"].razon_prov_pais)}). Estas cifras dependen de pesos asignados por el autor y deben validarse en el campo.`),
];

const alcance = [
  h1("1. Alcance, datos y límites"),
  p("El informe combina tres fuentes: el valor agregado bruto cantonal del Banco Central del Ecuador (BCE), la Encuesta Nacional de Empleo, Desempleo y Subempleo anual 2025 del INEC y estudios académicos sobre la provincia. El código de cálculo está en la carpeta analisis del repositorio."),
  bullet(run("VAB cantonal del BCE: ", { bold: true }), "14 actividades económicas, miles de dólares corrientes, años 2018, 2019 (provisional) y 2020. Son los años más recientes que pude obtener a nivel cantonal."),
  bullet(run("Sin minas y canteras: ", { bold: true }), "los cocientes de localización se calculan excluyendo esa actividad porque el petróleo distorsiona la estructura nacional. En Cotopaxi su peso es casi nulo."),
  bullet(run("Año 2020: ", { bold: true }), "fue el año de la pandemia. La estructura de ese año y la variación 2018-2020 reflejan la crisis y no una tendencia de largo plazo."),
  bullet(run("Precios corrientes: ", { bold: true }), "las variaciones son nominales."),
  bullet(run("Sin datos de empresas ni ocupaciones por provincia: ", { bold: true }), "el boletín principal del Registro Estadístico de Empresas 2025 del INEC no detalla a Cotopaxi, y las tablas de ocupación por provincia requieren la base de microdatos de la ENEMDU, que no se procesó. Por eso la demanda de profesionales se estima con una matriz de hipótesis."),
];

const matriz = [
  h1("2. La matriz productiva"),
  p(`En ${R.anio} las tres mayores actividades, sin minas y canteras, fueron ${top3.map((t) => `${t.actividad.toLowerCase()} (${pct(t.peso)})`).join(", ")}. El cociente de localización (LQ) compara el peso de cada actividad en Cotopaxi con su peso en el país: un valor de 1 indica una estructura igual a la nacional; más de 1,25 indica especialización y menos de 0,8 indica poca presencia.`),
  tabla(["Actividad", "Cotopaxi", "Ecuador", "LQ"],
    R.tabla_sectores.filter((s) => s.codigo !== "B").sort((a, b) => b.peso_prov_sin_minas - a.peso_prov_sin_minas)
      .map((s) => [s.actividad, pct(s.peso_prov_sin_minas), pct(s.peso_pais_sin_minas), n2(s.lq_sin_minas)]),
    [4826, 1400, 1400, 1400], [1, 2, 3]),
  pie(`Fuente: elaboración propia con VAB cantonal ${R.anio} del BCE. Porcentajes del VAB sin minas y canteras.`),
  imagen("estructura_productiva.png"),
  pie("Gráfico 1. Estructura productiva de Cotopaxi y de Ecuador."),
  imagen("cociente_localizacion.png"),
  pie("Gráfico 2. Cociente de localización. En rojo, las actividades especializadas (LQ de 1,25 o más)."),
  h2("2.1 Lectura"),
  bullet(run("Especializada: ", { bold: true }), R.especializada.map((e) => `${e.actividad.toLowerCase()} (${n2(e.lq)})`).join(", ") + ". La causa del peso de la enseñanza no se pudo determinar con estos datos y queda por confirmar."),
  bullet(run("Poco presente: ", { bold: true }), R.poco_presente.map((e) => `${e.actividad.toLowerCase()} (${n2(e.lq)})`).join(", ") + "."),
  bullet(run("Índice de Krugman: ", { bold: true }), `${n2(R.krugman)}. Es una diferencia moderada con la estructura nacional (0 sería igual y 1 totalmente distinta).`),
  p("Estos resultados matizan la idea de que la manufactura es uno de los pilares de la provincia. En el VAB del BCE la manufactura es menos de una décima parte de la economía provincial, y la agricultura casi un tercio. Las cadenas de lácteos, molinería y flores aparecen en la literatura como impulsores. En las cuentas del BCE las flores se cuentan dentro de la agricultura, mientras que los lácteos y la molinería se cuentan dentro de la manufactura, que pesa poco."),
];

const territorio = [
  h1("3. Distribución territorial"),
  tabla(["Cantón", "VAB (miles de USD)", "Peso provincial", "Actividad principal", "Peso de esa actividad"],
    R.tabla_cantones.map((c) => [c.canton, miles(c.vab_miles_usd), pct(c.peso_provincial), c.actividad_principal, pct(c.peso_actividad_principal)]),
    [1500, 1800, 1400, 2926, 1400], [1, 2, 4]),
  pie(`Fuente: elaboración propia con VAB cantonal ${R.anio} del BCE.`),
  p(`Latacunga produce ${pct(lat.peso_provincial)} del VAB, con una estructura más diversificada: su actividad principal pesa ${pct(lat.peso_actividad_principal)}. En La Maná, Salcedo y Pangua la agricultura pesa entre 38 % y 51 %; en Pujilí domina la construcción, y en Saquisilí y Sigchos, la enseñanza. Esto significa que la demanda de servicios profesionales se concentra en Latacunga, mientras que el resto de la provincia depende del agro y del gasto público.`),
];

const dinamica = [
  h1("4. Dinámica 2018-2020"),
  tabla(["Año", "VAB (miles de USD)", "Peso en Ecuador", "Índice de Krugman", "HHI Cotopaxi", "HHI Ecuador"],
    serie.map((s) => [String(s.anio), miles(s.vab_prov_miles_usd), pct(s.participacion_pais, 2), n2(s.krugman), n2(s.hhi_prov, 3), n2(s.hhi_pais, 3)]),
    [900, 2000, 1600, 1700, 1400, 1426], [1, 2, 3, 4, 5]),
  pie("Fuente: elaboración propia con VAB cantonal del BCE. El HHI mide concentración sectorial (sin minas)."),
  p(`El VAB provincial cayó ${pct(-R.crecimiento.var_prov_total)} entre ${R.crecimiento.anio0} y ${R.crecimiento.anio1}, frente a ${pct(-R.crecimiento.var_pais_total)} del país. La agricultura fue la única gran actividad que creció (${pct(C["A"].var_prov)}), mientras construcción (${pct(C["F"].var_prov)}), actividades profesionales (${pct(C["L-M-N"].var_prov)}), alojamiento y comida (${pct(C["I"].var_prov)}) y administración pública (${pct(C["O"].var_prov)}) retrocedieron con fuerza. La agricultura amortiguó la crisis, pero la economía quedó más concentrada: el HHI subió de ${n2(s0.hhi_prov, 3)} a ${n2(s1.hhi_prov, 3)}.`),
];

const laboral = [
  h1("5. Mercado laboral de Cotopaxi"),
  tabla(["Indicador (2025)", "Cotopaxi 2024", "Cotopaxi 2025", "Ecuador 2025"], [
    ["Empleo adecuado o pleno (% de la PEA)", "21,2 %", "25,7 %", "37,1 %"],
    ["Subempleo (% de la PEA)", "17,3 %", "20,5 %", "—"],
    ["Otro empleo no pleno (% de la PEA)", "32,2 %", "29,0 %", "—"],
    ["Empleo no remunerado (% de la PEA)", "27,8 %", "22,4 %", "—"],
    ["Desempleo (% de la PEA)", "1,3 %", "2,1 %", "—"],
    ["Tasa de participación global (% de la PET)", "89,0 %", "85,4 %", "—"],
    ["Empleo en el sector informal (% de las personas con empleo)", "69,6 %", "63,1 %", "—"],
  ], [4426, 1500, 1500, 1600], [1, 2, 3]),
  pie("Fuente: INEC, ENEMDU anual 2025, tablas 2 a 9. Se muestra el dato nacional solo donde el boletín lo informa en el texto."),
  p("Cotopaxi tuvo en 2025 la tasa de participación bruta más alta del país (62,4 %) y un desempleo muy bajo, pero con empleo de baja calidad: solo uno de cada cuatro trabajadores tiene empleo adecuado y casi dos de cada tres trabajan en el sector informal. Es de esperar que un mercado así demande pocos profesionales de tercer nivel en la empresa privada, y más formación técnica y de gestión de pequeños negocios; esa inferencia está por contrastar con las vacantes y la encuesta."),
  p("En el tejido empresarial, un estudio académico encuentra que Latacunga concentra el 55 % de las empresas de la provincia y que casi dos de cada tres mipymes carecen de estructura financiera formal (la zona de esa cifra no queda clara en la fuente)."),
];

const familias = R.tabla_demanda;
const demanda = [
  h1("6. Demanda potencial de profesionales"),
  h2("6.1 Método"),
  p("La matriz perfiles_por_sector.csv asigna a cada una de las 14 actividades un peso de 0 a 3 por familia profesional (0 = no la requiere; 3 = la requiere con alta intensidad). La intensidad de demanda de una familia en Cotopaxi es el promedio de esos pesos, ponderado por el peso de cada actividad en el VAB provincial (sin minas), dividido entre 3. Se compara con el mismo cálculo para el país: una razón mayor a 1 indica que la estructura productiva de Cotopaxi requiere esa familia con más intensidad que el promedio nacional."),
  p(run("Importante: ", { bold: true }), "los pesos de la matriz son un juicio del autor, no un dato. Miden qué profesionales usa cada actividad, no cuántos puestos hay ni cuánto se paga. Deben contrastarse con la encuesta, las entrevistas y las vacantes."),
  h2("6.2 Resultados"),
  tabla(["Familia profesional", "Cotopaxi", "Ecuador", "Razón", "Actividad que más aporta"],
    familias.map((f) => [f.familia, pct(f.intensidad_prov, 0), pct(f.intensidad_pais, 0), n2(f.razon_prov_pais), f.sector_que_mas_aporta]),
    [2400, 1100, 1100, 1000, 3426], [1, 2, 3]),
  pie("Fuente: elaboración propia. Intensidad en escala 0 a 100 %. Razón = Cotopaxi / Ecuador."),
  imagen("demanda_profesionales.png"),
  pie("Gráfico 3. Intensidad de demanda potencial por familia profesional (hipótesis)."),
  h2("6.3 Lectura"),
  bullet(run("Por encima del promedio nacional: ", { bold: true }), `veterinaria y zootecnia (${n2(demandaMap["Veterinaria y zootecnia"].razon_prov_pais)}), agronomía y agroindustria (${n2(demandaMap["Agronomía y agroindustria"].razon_prov_pais)}), ambiente (${n2(demandaMap["Ambiente y minería"].razon_prov_pais)}), comercio exterior y logística (${n2(demandaMap["Comercio exterior y logística"].razon_prov_pais)}) y educación (${n2(demandaMap["Educación"].razon_prov_pais)}).`),
  bullet(run("Por debajo: ", { bold: true }), `turismo (${n2(demandaMap["Turismo y hotelería"].razon_prov_pais)}), derecho y administración pública (${n2(demandaMap["Derecho y administración pública"].razon_prov_pais)}), ingeniería industrial y mecánica (${n2(demandaMap["Ingeniería industrial y mecánica"].razon_prov_pais)}) y las áreas de gestión y finanzas (alrededor de 0,90).`),
  bullet(run("Economía: ", { bold: true }), `la familia economía y finanzas tiene una intensidad de ${pct(demandaMap["Economía y finanzas"].intensidad_prov, 0)} y una razón de ${n2(demandaMap["Economía y finanzas"].razon_prov_pais)}: similar a la del país, algo menor. En Cotopaxi su demanda proviene sobre todo de la agricultura y el comercio, es decir, de análisis de costos, precios y mercados, y de la planificación pública.`),
  p("Esto sugiere que el economista cotopaxense tiene más posibilidades si combina su formación con el agro y el comercio exterior (economía agrícola, cadenas de valor, evaluación de proyectos), y menos como generalista de banca o servicios profesionales, que están poco desarrollados en la provincia."),
];

const implicaciones = [
  h1("7. Implicaciones para la carrera y la oferta académica"),
  bullet("Orientar los perfiles de salida de Economía hacia economía agraria, cadenas de valor, comercio exterior y evaluación de proyectos, que son donde la estructura productiva de Cotopaxi muestra más intensidad."),
  bullet("Reforzar herramientas de análisis de datos (Excel avanzado, Python o R), que O*NET identifica como requisito del puesto y que la matriz señala como demanda transversal."),
  bullet("Articular convenios con GAD, cooperativas, floricultoras y lácteos para pasantías y proyectos aplicados."),
  bullet("Considerar que la demanda de servicios avanzados se concentra en Latacunga, y que fuera de ella domina el agro."),
  bullet("Prever que muchos graduados trabajarán como consultores o en cargos cercanos (analista de costos, financiero, de proyectos) y no como economista."),
];

const limites = [
  h1("8. Límites y próximos pasos"),
  bullet("Los datos de VAB son de 2018 a 2020. Hay que actualizarlos cuando el BCE publique cuentas cantonales más recientes; el informe regional 2018-2023 del BCE solo detalla las provincias principales y no incluye a Cotopaxi."),
  bullet("La matriz sector-perfil es una hipótesis. Validarla con la encuesta a empresarios y el guion de entrevistas (carpeta del repositorio) y ajustar los pesos."),
  bullet("Falta el análisis de ocupaciones por provincia con la base de microdatos de la ENEMDU y el análisis del Registro Estadístico de Empresas a nivel cantonal."),
  bullet("Falta cruzar con la oferta académica provincial (titulados por carrera, SENESCYT) para medir brechas de oferta y demanda."),
  bullet("El VAB mide producción, no empleo: una actividad grande en VAB puede emplear pocos profesionales."),
];

const refs = [
  h1("Referencias"),
  ...[
    "Banco Central del Ecuador. Cuentas Cantonales: VAB cantonal 2018, 2019 (provisional) y 2020 (Can2018.xlsx, Can2019.xlsx, Can2020.xlsx). https://contenido.bce.fin.ec/documentos/Estadisticas/SectorReal/CuentasProvinciales/",
    "Banco Central del Ecuador (2026). Informe de resultados. Cuentas Nacionales Anuales Regionales 2018-2023. https://contenido.bce.fin.ec/documentos/informacioneconomica/cuentasnacionales/regionales/Informe%20resultados%20CNAR%202018-2023.pdf",
    "INEC. Encuesta Nacional de Empleo, Desempleo y Subempleo (ENEMDU), anual 2025. Boletín técnico. https://www.ecuadorencifras.gob.ec/documentos/web-inec/EMPLEO/2025/anual/Boletin_tecnico_anual_enero-diciembre_2025.pdf",
    "Análisis de los sistemas productivos locales: caso provincia de Cotopaxi-Ecuador. https://www.scielo.org.mx/scielo.php?pid=S0301-70362023000100079&script=sci_arttext",
    "O*NET OnLine. Economists, 19-3011.00. https://www.onetonline.org/link/summary/19-3011.00",
  ].map((t) => new Paragraph({ spacing: { after: 80 }, indent: { left: 360, hanging: 360 }, children: [run(t, { size: 20 })] })),
];

const doc = new Document({
  creator: "Informe de investigación", title: "Matriz productiva de Cotopaxi y demanda de profesionales",
  styles: {
    default: { document: { run: { font: FUENTE, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 48, bold: true, color: AZUL }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 32, bold: true, color: AZUL }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 26, bold: true, color: "2E75B6" }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "viñetas", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
      children: [run("Matriz productiva de Cotopaxi y demanda de profesionales", { size: 18, color: "7F7F7F" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [run("Página ", { size: 18, color: "7F7F7F" }), new TextRun({ children: [PageNumber.CURRENT], font: FUENTE, size: 18, color: "7F7F7F" })] })] }) },
    children: [...portada, ...resumen, ...alcance, ...matriz, ...territorio, ...dinamica, ...laboral, ...demanda, ...implicaciones, ...limites, ...refs],
  }],
});

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(salida, b); console.log(`Informe escrito en ${salida}`); });
