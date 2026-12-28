import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const connect = ["'self'", "https://api.crossref.org", // El mismo servidor por HTTP y por WebSocket (avisos de la edición compartida).
  ...(supabaseUrl ? [new URL(supabaseUrl).origin, new URL(supabaseUrl).origin.replace(/^http/, "ws")] : [])].join(" ");
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  // Next inyecta scripts en línea; un nonce exigiría render dinámico (ver SECURITY.md).
  // wasm-unsafe-eval: decodificadores de imagen de PDF.js. No habilita eval de JavaScript.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${connect}${dev ? " ws:" : ""}`,
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ],
  }, {
    // El marco aislado tiene origen opaco: necesita CORS para cargar el motor (archivos públicos).
    source: "/pyodide/:path*",
    headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
  }],
};
export default config;
