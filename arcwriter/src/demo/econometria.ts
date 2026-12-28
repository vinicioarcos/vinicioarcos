import type { JSONContent } from "@tiptap/core";
import { makeNode, makeProject } from "@/domain/factory";
import { makeReference } from "@/domain/references";
import type { DocNode, NodeKind, NodeStatus } from "@/domain/types";
import datos from "./datos.json";

const t = (text: string): JSONContent => ({ type: "text", text });
const p = (...parts: (string | JSONContent)[]): JSONContent =>
  ({ type: "paragraph", content: parts.map((x) => (typeof x === "string" ? t(x) : x)) });
const h = (text: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [t(text)] });
const m = (latex: string): JSONContent => ({ type: "inlineMath", attrs: { latex } });
const eq = (latex: string): JSONContent => ({ type: "blockMath", attrs: { latex } });
const block = (variant: string, ...content: JSONContent[]): JSONContent => ({ type: "academicBlock", attrs: { variant }, content });
const code = (text: string, language = "python"): JSONContent => ({ type: "codeBlock", attrs: { language }, content: [t(text)] });
const list = (...items: string[]): JSONContent => ({ type: "bulletList", content: items.map((i) => ({ type: "listItem", content: [p(i)] })) });
const table = (rows: string[][]): JSONContent => ({
  type: "table",
  content: rows.map((row, i) => ({ type: "tableRow", content: row.map((c) => ({ type: i ? "tableCell" : "tableHeader", content: [p(c)] })) })),
});

interface Chapter { title: string; synopsis: string; status: NodeStatus; kind?: NodeKind; body: JSONContent[] }

const chapters: Chapter[] = [
  { title: "Introducción a la econometría", synopsis: "Qué pregunta responde la econometría y qué exige una lectura causal.", status: "borrador", body: [
    p("La econometría combina teoría económica, datos y métodos estadísticos para medir relaciones y contrastar hipótesis."),
    block("definicion", p("Un modelo econométrico es una relación entre variables observadas que incluye un término de error con los factores no observados.")),
    block("resultado", p("Al terminar el capítulo, distinguir una asociación de un efecto causal.")),
  ] },
  { title: "Estadística y fundamentos matemáticos", synopsis: "Esperanza, varianza y covarianza.", status: "pendiente", body: [
    p("Para una variable aleatoria ", m("Y"), ", la varianza mide la dispersión alrededor de su esperanza."),
    eq("\\operatorname{Var}(Y) = E\\left[(Y - E[Y])^2\\right]"),
  ] },
  { title: "Regresión lineal simple", synopsis: "Mínimos cuadrados ordinarios con un regresor, sobre datos sintéticos.", status: "desarrollo", body: [
    p("El modelo con un solo regresor relaciona el logaritmo del salario ", m("y_i"), " con la escolaridad ", m("x_i"), "."),
    eq("y_i = \\beta_0 + \\beta_1 x_i + u_i"),
    block("teorema", p("Bajo los supuestos de Gauss-Markov, el estimador de mínimos cuadrados ordinarios es el de menor varianza entre los lineales e insesgados.")),
    eq("\\hat{\\beta}_1 = \\frac{\\sum_{i=1}^{n}(x_i-\\bar{x})(y_i-\\bar{y})}{\\sum_{i=1}^{n}(x_i-\\bar{x})^2}"),
    h("Aplicación con datos sintéticos"),
    block("advertencia", p("Los datos de este ejemplo son sintéticos, generados con semilla fija. No describen ninguna población real.")),
    code(datos.codigo),
    p("Resultados de ejecutar el código anterior fuera de la aplicación:"),
    table([["Término", "Coeficiente", "Error estándar", "Estadístico t"], ...datos.filas]),
    p(`Tabla 1. Regresión del logaritmo del salario sobre la escolaridad. n = ${datos.n}, R² = ${datos.r2}. Fuente: datos sintéticos.`),
    { type: "image", attrs: { src: datos.figura, alt: "Dispersión de escolaridad y logaritmo del salario con la recta ajustada" } },
    p("Figura 1. Datos sintéticos y recta de mínimos cuadrados. Fuente: scripts/generar_demo.py."),
    block("ejercicio", p("Cambia la semilla y compara el coeficiente estimado con el valor usado para generar los datos (0,085).")),
    block("solucion", p("El coeficiente varía entre muestras, pero se concentra alrededor de 0,085 porque el error se generó independiente de la escolaridad.")),
  ] },
  { title: "Regresión lineal múltiple", synopsis: "Control de variables y sesgo por omisión.", status: "investigacion", body: [
    eq("\\mathbf{y} = \\mathbf{X}\\boldsymbol{\\beta} + \\mathbf{u}, \\qquad \\hat{\\boldsymbol{\\beta}} = (\\mathbf{X}'\\mathbf{X})^{-1}\\mathbf{X}'\\mathbf{y}"),
    block("hipotesis", p("Omitir la habilidad sesga hacia arriba el retorno estimado de la escolaridad si ambas se correlacionan positivamente.")),
  ] },
  { title: "Inferencia estadística", synopsis: "Contrastes e intervalos de confianza.", status: "pendiente", body: [
    eq("t = \\frac{\\hat{\\beta}_j - \\beta_{j,0}}{\\operatorname{ee}(\\hat{\\beta}_j)}"),
  ] },
  { title: "Problemas econométricos", synopsis: "Heterocedasticidad, multicolinealidad, endogeneidad.", status: "pendiente", body: [
    list("Heterocedasticidad", "Multicolinealidad", "Autocorrelación", "Endogeneidad"),
  ] },
  { title: "Modelos de elección discreta", synopsis: "Logit y Probit.", status: "pendiente", body: [
    eq("P(y_i = 1 \\mid \\mathbf{x}_i) = \\frac{1}{1 + e^{-\\mathbf{x}_i'\\boldsymbol{\\beta}}}"),
    code("import statsmodels.api as sm\n\nmodelo = sm.Logit(y, sm.add_constant(X)).fit()\nprint(modelo.get_margeff().summary())"),
  ] },
  { title: "Series de tiempo", synopsis: "Estacionariedad y modelos ARIMA.", status: "pendiente", body: [
    eq("y_t = c + \\phi y_{t-1} + \\varepsilon_t, \\qquad |\\phi| < 1"),
  ] },
  { title: "Modelos de datos de panel", synopsis: "Efectos fijos y aleatorios.", status: "pendiente", body: [
    eq("y_{it} = \\alpha_i + \\mathbf{x}_{it}'\\boldsymbol{\\beta} + u_{it}"),
  ] },
  { title: "Evaluación de impacto", synopsis: "Diferencias en diferencias.", status: "pendiente", body: [
    eq("\\hat{\\tau} = (\\bar{y}_{T,1} - \\bar{y}_{T,0}) - (\\bar{y}_{C,1} - \\bar{y}_{C,0})"),
    block("metodologia", p("La identificación descansa en el supuesto de tendencias paralelas, que debe argumentarse y examinarse.")),
  ] },
  { title: "Aplicaciones económicas con Python", synopsis: "Flujo reproducible de principio a fin.", status: "pendiente", body: [
    p("El ejemplo usa datos sintéticos, generados por el propio código: no describen ninguna economía real. Coloca el cursor en el bloque y pulsa Ejecutar."),
    code(`import random, statistics

random.seed(2024)  # datos SINTÉTICOS, reproducibles
educacion = [random.randint(6, 20) for _ in range(500)]
log_salario = [1.2 + 0.08 * x + random.gauss(0, 0.3) for x in educacion]

ajuste = statistics.linear_regression(educacion, log_salario)
print(f"Retorno estimado de un año de educación: {ajuste.slope:.4f} (valor verdadero 0.08)")
print(f"Constante: {ajuste.intercept:.4f}")`),
    p("El siguiente gráfico usa la librería Matplotlib (ver las instrucciones de instalación). Los datos también son sintéticos."),
    code(`import random
import matplotlib.pyplot as plt

random.seed(2024)  # datos SINTÉTICOS
educacion = [random.randint(6, 20) for _ in range(500)]
log_salario = [1.2 + 0.08 * x + random.gauss(0, 0.3) for x in educacion]

plt.scatter(educacion, log_salario, s=8, alpha=0.5)
plt.xlabel("Años de educación")
plt.ylabel("Log del salario")
plt.title("Datos sintéticos")`),
    block("actividad", p("Cambia la semilla y el tamaño de la muestra. ¿Cuánto varía la estimación?")),
  ] },
  { title: "Referencias bibliográficas", synopsis: "Obras de consulta.", status: "borrador", kind: "references", body: [
    block("advertencia", p("Las referencias de este libro de demostración se escribieron a mano. Contrástalas con su fuente antes de citarlas.")),
    { type: "bibliography" },
  ] },
];

const book = (key: string, family: string[], title: string, year: number, publisher: string, edition?: string) => ({
  key,
  csl: {
    type: "book", title, publisher, ...(edition ? { edition } : {}), issued: { "date-parts": [[year]] },
    author: family.map((f) => { const [name, given] = f.split(", "); return { family: name!, given: given! }; }),
  },
});
const BOOKS = [
  book("angrist", ["Angrist, Joshua D.", "Pischke, Jörn-Steffen"], "Mostly harmless econometrics", 2009, "Princeton University Press"),
  book("greene", ["Greene, William H."], "Econometric analysis", 2018, "Pearson", "8"),
  book("hamilton", ["Hamilton, James D."], "Time series analysis", 1994, "Princeton University Press"),
  book("stock", ["Stock, James H.", "Watson, Mark W."], "Introduction to econometrics", 2019, "Pearson", "4"),
  book("wooldridge", ["Wooldridge, Jeffrey M."], "Introductory econometrics: A modern approach", 2020, "Cengage", "7"),
];
/** Qué obra se cita al final de cada capítulo (índice del capítulo → claves). */
const CITED: Record<number, string[]> = { 0: ["wooldridge", "stock"], 2: ["wooldridge"], 7: ["hamilton"], 9: ["angrist"], 8: ["greene"] };

export function demoProject() {
  const project = makeProject("Econometría Aplicada con Python: teoría, métodos y aplicaciones", {
    type: "Libro de texto", discipline: "Economía", audience: "Estudiantes de grado y posgrado",
    targetWords: 30000, objectives: "Enseñar a estimar e interpretar modelos econométricos de forma reproducible.",
  });
  const references = BOOKS.map((b) => makeReference(project.id, b.csl, "manual", ["demostración"]));
  const cite = (i: number): JSONContent[] => CITED[i] ? [p("Lectura recomendada ", {
    type: "citation",
    attrs: { cid: `demo-${project.id}-${i}`, items: CITED[i]!.map((key) => ({ id: references[BOOKS.findIndex((b) => b.key === key)]!.id })) },
  }, ".")] : [];
  const nodes: DocNode[] = chapters.map((c, i) =>
    makeNode(project.id, c.kind ?? "chapter", c.title, i + 1, {
      synopsis: c.synopsis, status: c.status, targetWords: c.kind === "references" ? 500 : 2500,
      content: { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [t(c.title)] }, ...c.body, ...cite(i)] },
    }));
  return { project, nodes, references };
}
