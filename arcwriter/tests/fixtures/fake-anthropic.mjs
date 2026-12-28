// Servidor de prueba con el formato de streaming de la API de Claude. No es un modelo.
import { rmSync } from "node:fs";
import { createServer } from "node:http";

rmSync(".data/e2e-usage.json", { force: true });
let last = null;

createServer((req, res) => {
  if (req.method === "GET") return res.end(JSON.stringify(last));
  let raw = "";
  req.on("data", (d) => (raw += d));
  req.on("end", () => {
    last = { body: JSON.parse(raw), beta: req.headers["anthropic-beta"] ?? "" };
    const { model, messages } = last.body;
    const content = messages[0].content;
    const prompt = content.at(-1).text;
    const selection = /<texto_seleccionado>\n([\s\S]*?)\n<\/texto_seleccionado>/.exec(prompt)?.[1];
    const documents = content.filter((c) => c.type === "document");
    const answer = selection ? `REVISADO: ${selection}` : "Respuesta simulada sobre tu material.";
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send("message_start", { message: { id: "msg_prueba", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } });
    send("content_block_start", { index: 0, content_block: { type: "text", text: "", citations: [] } });
    if (documents.length) {
      send("content_block_delta", { index: 0, delta: { type: "citations_delta", citation: { type: "char_location", cited_text: documents[0].source.data.slice(0, 60), document_index: 0, document_title: documents[0].title, start_char_index: 0, end_char_index: 60 } } });
    }
    for (const piece of [answer.slice(0, 5), answer.slice(5)]) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: piece } });
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: prompt.includes("respuesta cortada") ? "max_tokens" : "end_turn", stop_sequence: null }, usage: { output_tokens: 500 } });
    send("message_stop", {});
    res.end();
  });
}).listen(3199);
