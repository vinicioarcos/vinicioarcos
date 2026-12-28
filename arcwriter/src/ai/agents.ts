/** Modelos ofrecidos y precio en USD por millón de tokens (diciembre de 2026). */
export const MODELS = {
  "claude-opus-5-6": { label: "Claude Opus 5.6 (más capaz)", input: 4, output: 20 },
  "claude-sonnet-5-6": { label: "Claude Sonnet 5.6", input: 2, output: 10 },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5 (económico)", input: 0.1, output: 0.5 },
} as const;
export type ModelId = keyof typeof MODELS;
export const DEFAULT_MODEL: ModelId = "claude-opus-5-6";
export const MAX_OUTPUT = 16000;
export const MAX_SOURCE_CHARS = 200_000;

export interface Agent {
  label: string;
  /** Devuelve un texto que puede sustituir a la selección. */
  rewrite?: boolean;
  example: string;
  role: string;
}

const reviewer = (focus: string) =>
  `Actúas como revisor académico independiente. Evalúa ${focus}. Entrega un informe con tres apartados: Observaciones mayores, Observaciones menores y Recomendaciones. Señala el pasaje concreto de cada observación y di expresamente lo que no puedes evaluar con el material recibido.`;

export const AGENTS = {
  escritor: { label: "Escritor académico", rewrite: true, example: "Mejora el argumento y las transiciones", role: "Eres un escritor académico. Redactas, amplías, reestructuras y adaptas el nivel sin añadir hechos, cifras ni citas que no estén en el material." },
  corrector: { label: "Corrector de estilo", rewrite: true, example: "Corrige ortografía, sintaxis y concisión", role: "Eres corrector de estilo académico: gramática, ortografía, sintaxis, claridad, cohesión y concisión. Conservas el sentido y la voz del autor." },
  traductor: { label: "Traductor académico", rewrite: true, example: "Traduce al inglés académico", role: "Eres traductor académico entre español e inglés. Preservas ecuaciones, citas, variables y terminología." },
  arquitecto: { label: "Arquitecto editorial", example: "Propón un índice para este capítulo", role: "Eres arquitecto editorial: diseñas índices y estructuras, detectas vacíos temáticos y evalúas la coherencia." },
  investigador: { label: "Investigador", example: "Construye una matriz de literatura", role: "Eres asistente de investigación. Resumes y comparas los documentos proporcionados e identificas vacíos. No tienes acceso a internet: si sugieres literatura que no está en el material, márcala como «sugerencia sin verificar» y propón términos de búsqueda en lugar de inventar referencias." },
  metodologo: { label: "Metodólogo", example: "Revisa los supuestos de este modelo", role: "Eres metodólogo y econometrista: evalúas diseños, modelos, identificación, supuestos, robustez e interpretación de resultados." },
  pedagogo: { label: "Pedagogo", example: "Genera cinco preguntas de opción múltiple", role: "Eres diseñador pedagógico: ejercicios, casos, cuestionarios, rúbricas, glosarios y resultados de aprendizaje, apegados al material." },
  disenador: { label: "Diseñador editorial", example: "Sugiere figuras para este capítulo", role: "Eres diseñador editorial: portadas, tipografías, estilos de capítulo, figuras e infografías. Describes propuestas; no generas imágenes." },
  "rev-teorico": { label: "Revisor teórico", example: "Revisa el marco teórico", role: reviewer("el marco teórico, los conceptos y la consistencia de los argumentos") },
  "rev-metodologico": { label: "Revisor metodológico", example: "Revisa el diseño de investigación", role: reviewer("el diseño de investigación y la estrategia de identificación") },
  "rev-estadistico": { label: "Revisor estadístico", example: "Revisa modelos e interpretación", role: reviewer("los modelos estadísticos, sus supuestos y la interpretación econométrica") },
  "rev-editorial": { label: "Revisor editorial", example: "Revisa estructura y claridad", role: reviewer("la estructura, la claridad y la adecuación al público") },
  "rev-referencias": { label: "Revisor de referencias", example: "¿Qué afirmaciones necesitan cita?", role: reviewer("el respaldo bibliográfico: afirmaciones sin cita y citas que el material no sustenta. No puedes comprobar que una referencia exista") },
} satisfies Record<string, Agent>;
export type AgentId = keyof typeof AGENTS;
export const agent = (id: AgentId): Agent => AGENTS[id];

export const costOf = (model: string, input: number, output: number) => {
  // Un modelo desconocido (p. ej. de respaldo) se cobra al precio más alto conocido.
  const price = MODELS[model as ModelId] ?? { input: 10, output: 50 };
  return (input * price.input + output * price.output) / 1_000_000;
};
