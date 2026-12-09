import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const ALLOWED_AI_HOSTS = [
  "https://integrate.api.nvidia.com/",
  "https://api.openai.com/",
  "https://api.groq.com/openai/",
  "https://openrouter.ai/api/"
];

function devAiProxyPlugin() {
  return {
    name: "dev-ai-proxy",
    configureServer(server) {
      server.middlewares.use("/api/ai-proxy", async (req, res, next) => {
        if (req.method !== "POST") return next();
        try {
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const { targetUrl, payload, method } = JSON.parse(raw || "{}");
          if (!targetUrl || !ALLOWED_AI_HOSTS.some(p => targetUrl.startsWith(p))) {
            res.statusCode = 400;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: "Target AI endpoint is not in the allowlist." }));
            return;
          }
          const reqMethod = method === "GET" ? "GET" : "POST";
          const upstream = await fetch(targetUrl, {
            method: reqMethod,
            headers: {
              "Content-Type": "application/json",
              ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {})
            },
            ...(reqMethod === "POST" ? { body: JSON.stringify(payload) } : {})
          });
          const text = await upstream.text();
          res.statusCode = upstream.status;
          res.setHeader("Content-Type", upstream.headers.get("Content-Type") || "application/json");
          res.end(text);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: err.message || "Dev AI proxy failed" }));
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [
    devAiProxyPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "manifest.webmanifest"],
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true
      }
    })
  ],
  test: {
    environment: "jsdom"
  }
});
