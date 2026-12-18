// Genera el informe final en Word.
// Uso: node generar_informe.js [carpeta_resultados] [salida.docx]
// Si carpeta_resultados/resumen.json existe, llena la sección de resultados;
// si no, deja marcadores [PENDIENTE] para completar tras el trabajo de campo.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  Header, Footer, AlignmentType, HeadingLevel, BorderStyle, WidthType,
  ShadingType, LevelFormat, PageNumber, PageBreak,
} = require("docx");

const dirRes = process.argv[2] || path.join(__dirname, "..", "analisis", "resultados");
const salida = process.argv[3] || path.join(__dirname, "informe_final_economistas_cotopaxi.docx");
const rutaJson = path.join(dirRes, "resumen.json");
const R = fs.existsSync(rutaJson) ? JSON.parse(fs.readFileSync(rutaJson, "utf-8")) : null;

const FUENTE = "Calibri";
const AZUL = "1F4E79";
const ANCHO = 9026; // A4 con márgenes de 2,54 cm

const pct = (x) => `${(100 * x).toFixed(1).replace(".", ",")} %`;
const usd = (x) => `USD ${Math.round(x).toLocaleString("es-EC")}`;

// ---------- utilidades de documento ----------
const run = (t, o = {}) => new TextRun({ text: t, font: FUENTE, ...o });
const pendiente = (t) => run(`[PENDIENTE: ${t}]`, { shading: { type: ShadingType.CLEAR, fill: "FFF200", color: "auto" }, bold: true });
const p = (...hijos) => new Paragraph({
  spacing: { after: 120, line: 276 },
  alignment: AlignmentType.JUSTIFIED,
  children: hijos.map((h) => (typeof h === "string" ? run(h) : h)),
});
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [run(t)] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t)] });
const bullet = (...hijos) => new Paragraph({
  numbering: { reference: "viñetas", level: 0 },
  spacing: { after: 60 },
  children: hijos.map((h) => (typeof h === "string" ? run(h) : h)),
});
const pie = (t) => new Paragraph({
  spacing: { before: 60, after: 200 },
  children: [run(t, { italics: true, size: 18, color: "595959" })],
});

const borde = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
const bordes = { top: borde, bottom: borde, left: borde, right: borde };
function celda(texto, ancho, { cab = false, alin = AlignmentType.LEFT } = {}) {
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    borders: bordes,
    shading: cab ? { fill: AZUL, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({
      alignment: alin,
      children: [run(String(texto), { size: 20, bold: cab, color: cab ? "FFFFFF" : undefined })],
    })],
  });
}
function tabla(cabeceras, filas, anchos, numericas = []) {
  const alin = (i) => (numericas.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT);
  return new Table({
    width: { size: ANCHO, type: WidthType.DXA },
    columnWidths: anchos,
    rows: [
      new TableRow({ cantSplit: true, tableHeader: true, children: cabeceras.map((c, i) => celda(c, anchos[i], { cab: true, alin: alin(i) })) }),
      ...filas.map((f) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, anchos[i], { alin: alin(i) })) })),
    ],
  });
}
function imagen(nombre, alto = 362) {
  const ruta = path.join(dirRes, nombre);
  if (!fs.existsSync(ruta)) return p(pendiente(`insertar el gráfico ${nombre}`));
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new ImageRun({ type: "png", data: fs.readFileSync(ruta), transformation: { width: 580, height: alto },
      altText: { title: nombre, description: `Gráfico ${nombre}`, name: nombre } })],
  });
}
const ORDEN_TAM = ["1-9", "10-49", "50-199", "200 o más", "Total"];
const porTamano = (a, b) => ORDEN_TAM.indexOf(a.grupo) - ORDEN_TAM.indexOf(b.grupo);
const salto = () => new Paragraph({ children: [new PageBreak()] });

// ---------- contenido ----------
const portada = [
  new Paragraph({ spacing: { before: 2400 }, children: [] }),
  new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 240 },
    children: [run("INFORME DE INVESTIGACIÓN", { size: 24, bold: true, color: "7F7F7F" })] }),
  new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 240 },
    children: [run("Los economistas en Cotopaxi: actividades de la ocupación y demanda del mercado laboral en Latacunga")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Autor: ", { bold: true }), pendiente("nombre y filiación")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Fecha: ", { bold: true }), run("diciembre de 2026")] }),
  new Paragraph({ spacing: { after: 120 }, children: [run("Estado: ", { bold: true }),
    run(R ? (R.simulado ? "BORRADOR CON DATOS SIMULADOS. No usar para conclusiones." : "Versión con resultados de campo.")
          : "Plantilla. Contexto verificado; resultados de campo pendientes.")] }),
];
if (R && R.simulado) {
  portada.push(new Paragraph({
    spacing: { before: 240 }, shading: { fill: "FDE9E7", type: ShadingType.CLEAR, color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color: "C1121F", space: 8 } },
    children: [run("Los resultados de este documento provienen de una base simulada para probar el flujo de análisis. No describen la realidad de Latacunga.", { bold: true, color: "C1121F" })],
  }));
}
portada.push(salto());


// Resumen ejecutivo
function resumenEjecutivo() {
  const base = [
    h1("Resumen ejecutivo"),
    p("Este informe examina qué hace un economista según la base de datos ocupacional O*NET (código 19-3011.00), qué tan presentes están esas actividades en la economía de Cotopaxi y si los empresarios y las instituciones de Latacunga van a necesitar esos servicios."),
  ];
  if (!R) {
    return base.concat([
      p("Hallazgos del contexto: Latacunga concentra el 55 % de las empresas de la provincia y el 64,33 % del valor agregado bruto (datos de 2019). La economía descansa en la agricultura, la manufactura y el comercio, con la floricultura y los lácteos como motores. Predominan las pequeñas empresas, y casi dos de cada tres mipymes carecen de estructura financiera formal (según un estudio cuya zona no queda clara)."),
      p("No existe una medición de la demanda de economistas en Latacunga. ", pendiente("completar con los resultados de la encuesta y las entrevistas: porcentaje de demanda potencial y efectiva, sectores y funciones con mayor necesidad")),
    ]);
  }
  const b = [
    p(`Se encuestó a ${R.n} empresas${R.ponderado ? " (resultados ponderados por estrato)" : ""}. La demanda potencial de un profesional con las funciones del economista es de ${pct(R.potencial.p)} (IC 95 %: ${pct(R.potencial.lo)} a ${pct(R.potencial.hi)}). La demanda efectiva, es decir, la de empresas que aceptarían pagar USD 900 o más al mes, es de ${pct(R.efectiva.p)} (IC 95 %: ${pct(R.efectiva.lo)} a ${pct(R.efectiva.hi)}). Solo ${pct(R.ya_tiene_economista)} de las empresas ya cuenta con un economista o analista.`),
  ];
  const conf = R.sector_potencial.filter((s) => !s.poco_confiable).sort((a, c) => c.p - a.p);
  if (conf.length) b.push(p(`El sector con mayor demanda potencial es ${conf[0].grupo} (${pct(conf[0].p)}, n = ${conf[0].n}).`));
  return base.concat(b);
}

// Introducción
const introduccion = [
  h1("1. Introducción"),
  p("La carrera de Economía forma profesionales para analizar datos, proyectar tendencias y evaluar políticas. La pregunta práctica para una universidad de provincia es si el mercado local absorbe ese perfil o si los graduados deben emigrar o insertarse en puestos de otras áreas."),
  h2("1.1 Objetivo general"),
  p("Determinar si las empresas e instituciones de Latacunga demandarán, en los próximos años, las funciones que O*NET asigna al economista."),
  h2("1.2 Objetivos específicos"),
  bullet("Describir las actividades, conocimientos y herramientas de la ocupación Economists (19-3011.00) y adaptarlas al contexto de Cotopaxi."),
  bullet("Caracterizar la estructura productiva y el mercado laboral de Latacunga con fuentes verificables."),
  bullet("Medir la demanda potencial y efectiva de esas funciones entre los empresarios."),
  bullet("Identificar las brechas de perfil y las barreras para la contratación."),
];

// Marco: O*NET
const marcoOnet = [
  h1("2. La ocupación: economistas según O*NET"),
  p("O*NET define al economista como el profesional que realiza investigación, prepara informes o formula planes para resolver problemas económicos de producción y distribución de bienes y servicios, o de política monetaria y fiscal. Puede recopilar y procesar datos con técnicas de muestreo y métodos econométricos. Títulos frecuentes: asesor económico, analista económico, consultor económico, especialista en desarrollo económico, economista de proyectos y economista tributario."),
  h2("2.1 Tareas y su equivalente en Cotopaxi"),
  tabla(["Tarea O*NET", "Equivalente en Cotopaxi", "Quién la demandaría"], [
    ["Estudiar datos económicos y estadísticos de un área (finanzas, trabajo, agricultura)", "Costos de rosas, leche y brócoli; precios al productor; mercado laboral provincial", "Floricultoras, lácteos, agroindustria, MAG, GAD"],
    ["Compilar, analizar e informar datos; pronosticar tendencias con modelos matemáticos y estadísticos", "Proyección de exportaciones de flores, precios lácteos y ventas del comercio", "Exportadoras, industrias, cooperativas, cámaras"],
    ["Estudiar el impacto socioeconómico de nuevas políticas públicas", "Efecto del IVA, aranceles o salario básico sobre las empresas locales; evaluación de proyectos del PDOT", "GAD municipales y provincial, gremios"],
    ["Explicar el impacto económico de las políticas al público", "Informes para concejos, audiencias y rendición de cuentas", "GAD, cámaras, universidad"],
    ["Revisar documentos escritos por otros", "Revisión de estudios de factibilidad, proyectos de crédito y planes de negocio", "Cooperativas, banca, consultoras, GAD"],
  ], [3000, 3326, 2700]),
  pie("Fuente: elaboración propia a partir de O*NET OnLine, ficha 19-3011.00."),
  h2("2.2 Conocimientos, herramientas y formación"),
  bullet(run("Conocimientos principales: ", { bold: true }), "matemáticas, economía y contabilidad, inglés, computación y electrónica, educación y capacitación."),
  bullet(run("Herramientas: ", { bold: true }), "SPSS, Minitab, SAS, MATLAB, Python, R, C++, Java, Excel, PowerPoint y VBA."),
  bullet(run("Formación: ", { bold: true }), "zona de trabajo 5 (preparación extensa). Los encuestados de O*NET indican que el puesto exige maestría (50 %), doctorado (25 %) o licenciatura (21 %)."),
  bullet(run("Referencia de Estados Unidos: ", { bold: true }), "salario mediano 2025 de USD 124 720 al año, 18 600 empleados y crecimiento proyectado de 5 % a 6 % entre 2025 y 2035. Son datos de EE. UU. y no se pueden trasladar a Ecuador."),
  p("Lectura para Cotopaxi: el puesto de economista en sentido estricto es de posgrado y se concentra en el gobierno y la consultoría. Por eso la demanda local probablemente se exprese en puestos cercanos, como analista económico, financiero, de costos o de proyectos, y en docencia."),
];

// Contexto
const contexto = [
  h1("3. Contexto económico de Latacunga y Cotopaxi"),
  tabla(["Indicador", "Dato", "Fuente"], [
    ["Peso de Latacunga en la provincia", "55 % de las empresas y 64,33 % del VAB (2019)", "Sistemas productivos locales de Cotopaxi (SciELO)"],
    ["Sectores dominantes", "Agricultura, manufactura y comercio; cerca del 1,6 % del PIB nacional", "El Comercio"],
    ["Floricultura", "Principales fincas exportadoras de rosas del país; más de la mitad de la mano de obra local", "Vistazo"],
    ["Pymes del cantón", "991 registradas en el INEC (estudio de 2025)", "Repositorio UTC"],
    ["Estructura financiera de las mipymes", "Cerca del 65 % carece de estructura formal (zona no precisada en el estudio)", "Estudios académicos de pymes"],
    ["Empleo adecuado provincial", "21,2 % (2024) y 25,7 % (2025), frente a 37,1 % nacional en el boletín; subempleo 20,5 %, otro empleo no pleno 29,0 %, empleo no remunerado 22,4 % y desempleo 2,1 % (2025)", "INEC, ENEMDU anual 2025, tablas 3 a 8"],
  ], [2400, 3926, 2700]),
  pie("Cifras de empleo verificadas contra el boletín técnico anual del INEC; las demás cifras provienen de estudios de años anteriores."),
  p("El estudio de sistemas productivos describe a Cotopaxi con un tejido empresarial débil y a Latacunga como el centro de un esquema centro-periferia. Primicias señaló además que la provincia no lidera el empleo adecuado del país, a diferencia de lo afirmado en un discurso oficial."),
];

// Metodología
const metodologia = [
  h1("4. Metodología"),
  p("El estudio combina cuatro fuentes para triangular la demanda: una encuesta a empresarios, entrevistas a actores clave, una revisión de vacantes publicadas y un seguimiento a graduados."),
  bullet(run("Encuesta: ", { bold: true }), "instrumento de 10 a 12 minutos con módulos de perfil de la empresa, funciones que se hacen hoy, necesidad futura, disposición a contratar, herramientas y barreras. Muestreo estratificado por sector y tamaño sobre el Directorio de Empresas del INEC; referencia de 190 encuestas, por recalcular con el universo real."),
  bullet(run("Entrevistas: ", { bold: true }), "semiestructuradas, con módulos para gremios, GAD y entidades públicas, cooperativas y banca, empresas exportadoras y academia. Referencia de 3 a 5 por grupo, hasta saturar los temas."),
  bullet(run("Vacantes: ", { bold: true }), "revisión de ofertas para Cotopaxi en el Servicio Público de Empleo y portales de empleo."),
  bullet(run("Definiciones: ", { bold: true }), "demanda potencial = intención de contratar o alta necesidad (4 o 5) en al menos dos funciones, sin rechazar la incorporación; demanda efectiva = demanda potencial con disposición a pagar USD 900 o más al mes."),
  bullet(run("Análisis: ", { bold: true }), "proporciones con intervalos de Wilson al 95 %, ponderación por estrato cuando corresponde, y marca de poca confiabilidad en grupos con menos de 10 empresas. El código está en la carpeta analisis del repositorio."),
];

// Resultados
function resultados() {
  const out = [h1("5. Resultados")];
  if (!R) {
    return out.concat([
      p(pendiente("ejecutar el análisis con los datos reales y regenerar este informe; esta sección se llena sola desde analisis/resultados/resumen.json")),
      p("Tablas y gráficos que se incluirán: demanda potencial y efectiva global, por sector y por tamaño de empresa; necesidad y brecha por función; salario de reserva; modalidades de contratación preferidas; síntesis de entrevistas."),
    ]);
  }
  const w = [2800, 1000, 1700, 2000, 1526];
  const filasGrupo = (arr) => arr.map((g) => [g.grupo, g.n, pct(g.p), `${pct(g.lo)} a ${pct(g.hi)}`, g.poco_confiable ? "poco confiable" : ""]);
  out.push(
    h2("5.1 Demanda global"),
    tabla(["Indicador", "Resultado", "IC 95 %"], [
      ["Demanda potencial", pct(R.potencial.p), `${pct(R.potencial.lo)} a ${pct(R.potencial.hi)}`],
      ["Demanda efectiva (USD 900 o más)", pct(R.efectiva.p), `${pct(R.efectiva.lo)} a ${pct(R.efectiva.hi)}`],
      ["Empresas que ya tienen un economista o analista", pct(R.ya_tiene_economista), "—"],
    ], [4400, 1900, 2726], [1, 2]),
    pie(`Empresas encuestadas: ${R.n}.${R.ponderado ? " Proporciones ponderadas." : ""}`),
    h2("5.2 Por sector"),
    imagen("demanda_por_sector.png"),
    pie("Gráfico 1. Demanda potencial y efectiva por sector."),
    tabla(["Sector", "n", "Potencial", "IC 95 %", "Aviso"], filasGrupo(R.sector_potencial), w, [1, 2]),
    pie("Tabla de demanda potencial por sector. Los grupos con menos de 10 empresas no permiten conclusiones."),
    h2("5.3 Por tamaño de empresa"),
    tabla(["Tamaño (trabajadores)", "n", "Potencial", "IC 95 %", "Aviso"], filasGrupo([...R.tamano_potencial].sort(porTamano)), w, [1, 2]),
    pie("Demanda potencial por tamaño de empresa."),
    h2("5.4 Funciones: necesidad y brecha"),
    imagen("funciones_brecha.png"),
    pie("Gráfico 2. Funciones con alta necesidad y funciones necesarias sin responsable."),
    tabla(["Función", "Alta necesidad", "La hace un economista", "Nadie la hace", "Necesaria y sin responsable"],
      R.funciones.map((f) => [f.funcion, pct(f.pct_alta_necesidad), pct(f.pct_la_hace_economista), pct(f.pct_nadie_la_hace), pct(f.pct_brecha_necesaria_y_sin_responsable)]),
      [2926, 1500, 1600, 1300, 1700], [1, 2, 3, 4]),
    pie("Porcentaje de empresas."),
  );
  if (R.salario.length) {
    out.push(h2("5.5 Salario de reserva y modalidad"),
      tabla(["Tamaño", "n", "Mediana", "Promedio ponderado"],
        [...R.salario].sort(porTamano).map((s) => [s.grupo, Math.round(s.n), usd(s.mediana), usd(s.promedio_ponderado)]),
        [3000, 1200, 2300, 2526], [1, 2, 3]),
      pie("Punto medio del rango elegido por empresas dispuestas a contratar; USD mensuales a tiempo completo."));
  }
  if (R.modalidades.length) {
    out.push(p("Modalidad preferida entre las empresas con demanda potencial: " +
      R.modalidades.sort((a, b) => b.p - a.p).map((m) => `${m.modalidad.toLowerCase()} (${pct(m.p)})`).join("; ") + "."));
  }
  out.push(h2("5.6 Entrevistas y vacantes"), p(pendiente("sintetizar los temas de las entrevistas y el conteo de vacantes; clasificar cada afirmación como declarada u observada")));
  return out;
}

// Discusión
function discusion() {
  const o = [h1("6. Discusión y conclusiones")];
  if (!R) {
    return o.concat([
      p("Hipótesis de trabajo, por contrastar con los datos de campo: la demanda probable es de servicios (consultoría, análisis de costos y evaluación de proyectos), del sector público, de cooperativas y banca, y de docencia, más que de puestos fijos de economista en la empresa privada local."),
      p("A favor: las mipymes sin estructura financiera formal necesitan análisis de costos y evaluación de proyectos; las exportadoras enfrentan precios, aranceles y tipo de cambio; los GAD evalúan políticas y proyectos. En contra: casi todas las empresas son pequeñas y contratan contadores o administradores; el empleo adecuado es bajo; el puesto de economista exige posgrado y el mercado de analistas se concentra en Pichincha."),
      p(pendiente("confirmar o descartar la hipótesis con los resultados de la sección 5")),
    ]);
  }
  o.push(p("Lectura preliminar de los resultados, a revisar por el autor antes de publicar:"));
  o.push(bullet(`La demanda potencial (${pct(R.potencial.p)}) supera con claridad a la efectiva (${pct(R.efectiva.p)}): hay interés, pero una parte de él no se traduce en disposición a pagar un salario de tercer nivel.`));
  const top = [...R.funciones].sort((a, b) => b.pct_brecha_necesaria_y_sin_responsable - a.pct_brecha_necesaria_y_sin_responsable)[0];
  o.push(bullet(`La función con mayor brecha es "${top.funcion}" (${pct(top.pct_brecha_necesaria_y_sin_responsable)} de las empresas la necesitan y nadie la hace).`));
  o.push(bullet(`Solo ${pct(R.ya_tiene_economista)} de las empresas ya tiene un economista o analista, lo que indica un mercado poco desarrollado.`));
  o.push(p(pendiente("interpretar por sector y tamaño, contrastar con entrevistas y vacantes, y redactar la conclusión final")));
  return o;
}

const limitaciones = [
  h1("7. Limitaciones"),
  bullet("La demanda declarada no es demanda observada: una empresa puede decir que contrataría y no hacerlo."),
  bullet("Si la muestra no es probabilística, los intervalos de confianza son solo orientativos y los resultados no se generalizan al cantón."),
  bullet("Los grupos con menos de 10 empresas no permiten conclusiones por sector o tamaño."),
  bullet("Los datos de O*NET (salarios, empleo, proyecciones) corresponden a Estados Unidos."),
  bullet("Algunas cifras del contexto económico provienen de estudios de años anteriores (VAB de 2019 y 2020)."),
];

const recomendaciones = [
  h1("8. Recomendaciones preliminares"),
  p("Sujetas a los resultados de campo:"),
  bullet("Alinear la malla de la carrera con las cinco tareas O*NET y con las herramientas que piden los empleadores (Excel avanzado, Python o R, evaluación de proyectos)."),
  bullet("Ofrecer servicios de extensión a mipymes (costos, presupuesto, evaluación de proyectos) como puerta de entrada al mercado."),
  bullet("Firmar convenios de pasantías con GAD, cooperativas y exportadoras que declaren interés."),
  bullet("Dar seguimiento sistemático a los graduados para medir la inserción y el ingreso."),
];

const referencias = [
  h1("Referencias"),
  ...[
    "O*NET OnLine. Economists, 19-3011.00. https://www.onetonline.org/link/summary/19-3011.00",
    "Análisis de los sistemas productivos locales: caso provincia de Cotopaxi-Ecuador. SciELO México. https://www.scielo.org.mx/scielo.php?pid=S0301-70362023000100079&script=sci_arttext",
    "INEC. Encuesta Nacional de Empleo, Desempleo y Subempleo (ENEMDU), anual 2025. https://www.ecuadorencifras.gob.ec/documentos/web-inec/EMPLEO/2025/anual/Boletin_tecnico_anual_enero-diciembre_2025.pdf",
    "Primicias. El empleo pleno en Ecuador no ha crecido, según el INEC. https://www.primicias.ec/economia/empleo-pleno-ecuador-cotopaxi-inec-daniel-noboa-108023/",
    "El Comercio. La agricultura e industria abarcan el 59 % de la economía de Cotopaxi. https://www.elcomercio.com/actualidad/negocios/agricultura-industria-provincia-cotopaxi-manufactura/",
    "Vistazo. Cotopaxi, la provincia que florece a las nuevas exigencias de los mercados. https://www.vistazo.com/amp/portafolio/provincias/cotopaxi-provincia-florece-nuevas-exigencias-mercados-JM3970128",
    "GAD Municipal de Latacunga. Plan de Desarrollo del Cantón Latacunga 2016-2028.",
    "Repositorio de la Universidad Técnica de Cotopaxi. Tesis sobre pymes, lácteos y floricultura de Latacunga. https://repositorio.utc.edu.ec/",
  ].map((t) => new Paragraph({ spacing: { after: 80 }, indent: { left: 360, hanging: 360 }, children: [run(t, { size: 20 })] })),
];

const anexos = [
  h1("Anexos"),
  bullet("Anexo A. Encuesta a empresarios: encuesta_demanda_economistas_latacunga.md."),
  bullet("Anexo B. Guion de entrevistas a actores clave: guion_entrevistas_actores_clave_cotopaxi.md."),
  bullet("Anexo C. Código de análisis en Python: carpeta analisis."),
];

// ---------- ensamblado ----------
const doc = new Document({
  creator: "Informe de investigación",
  title: "Los economistas en Cotopaxi",
  styles: {
    default: { document: { run: { font: FUENTE, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 48, bold: true, color: AZUL },
        paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 32, bold: true, color: AZUL },
        paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FUENTE, size: 26, bold: true, color: "2E75B6" },
        paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "viñetas", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
      children: [run("Economistas en Cotopaxi: demanda del mercado laboral", { size: 18, color: "7F7F7F" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [run("Página ", { size: 18, color: "7F7F7F" }), new TextRun({ children: [PageNumber.CURRENT], font: FUENTE, size: 18, color: "7F7F7F" })] })] }) },
    children: [
      ...portada, ...resumenEjecutivo(), ...introduccion, ...marcoOnet, ...contexto,
      ...metodologia, ...resultados(), ...discusion(), ...limitaciones, ...recomendaciones, ...referencias, ...anexos,
    ],
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(salida, buf);
  console.log(`Informe escrito en ${salida} (${R ? (R.simulado ? "con datos SIMULADOS" : "con resultados de campo") : "plantilla sin resultados"})`);
});
