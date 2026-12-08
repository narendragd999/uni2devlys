const ALLOWED_AI_HOSTS = [
  "https://integrate.api.nvidia.com/",
  "https://api.openai.com/",
  "https://api.groq.com/openai/",
  "https://openrouter.ai/api/"
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/ai-proxy") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization"
          }
        });
      }

      if (request.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      try {
        const authHeader = request.headers.get("Authorization") || "";
        const { targetUrl, payload, method } = await request.json();

        if (!targetUrl || !ALLOWED_AI_HOSTS.some(prefix => targetUrl.startsWith(prefix))) {
          return Response.json({ error: "Target AI endpoint is not in the allowlist." }, { status: 400 });
        }

        const reqMethod = method === "GET" ? "GET" : "POST";
        const upstream = await fetch(targetUrl, {
          method: reqMethod,
          headers: {
            "Content-Type": "application/json",
            ...(authHeader ? { Authorization: authHeader } : {})
          },
          ...(reqMethod === "POST" ? { body: JSON.stringify(payload) } : {})
        });

        const text = await upstream.text();
        return new Response(text, {
          status: upstream.status,
          headers: {
            "Content-Type": upstream.headers.get("Content-Type") || "application/json",
            "Cache-Control": "no-store"
          }
        });
      } catch (err) {
        return Response.json({ error: err.message || "AI proxy request failed" }, { status: 502 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
