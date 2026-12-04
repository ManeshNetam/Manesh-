// Universal 3D Movie Studio - self-hosted AI foundation
// No third-party AI provider or API key is used. Run Ollama locally on the same
// computer/server and install a model before using /api/ai/chat.
// Node.js 18+ required.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const OLLAMA_HOST = (process.env.OLLAMA_HOST || "http://127.0.0.1:11434").replace(/\/$/, "");
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen2.5:7b";
const FRONTEND_FILE = path.join(__dirname, "Universal_3D_Movie_Studio.html");

function send(res, status, data, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(data) : data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) { reject(new Error("Request too large")); req.destroy(); }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}
async function ollama(pathname, options = {}) {
  const response = await fetch(OLLAMA_HOST + pathname, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data.error || `Local AI engine returned HTTP ${response.status}`));
  return data;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400"
    });
    return res.end();
  }
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      let aiReady = false;
      try {
        const tags = await ollama("/api/tags");
        aiReady = Array.isArray(tags.models) && tags.models.some(m => m.name === OLLAMA_MODEL || m.name.startsWith(OLLAMA_MODEL + ":"));
      } catch {}
      return send(res, 200, {
        status: "ok",
        aiProvider: "self-hosted-local",
        thirdPartyAiApiRequired: false,
        localEngine: "Ollama",
        model: OLLAMA_MODEL,
        localModelReady: aiReady
      });
    }
    if (req.method === "GET" && url.pathname === "/api/ai/status") {
      try {
        const tags = await ollama("/api/tags");
        const models = Array.isArray(tags.models) ? tags.models.map(m => m.name) : [];
        return send(res, 200, { engine: "Ollama", connected: true, selectedModel: OLLAMA_MODEL, installedModels: models, ready: models.some(m => m === OLLAMA_MODEL || m.startsWith(OLLAMA_MODEL + ":")), thirdPartyAiApiRequired: false });
      } catch (error) {
        return send(res, 503, { engine: "Ollama", connected: false, selectedModel: OLLAMA_MODEL, ready: false, thirdPartyAiApiRequired: false, message: "Local AI engine is not running on this computer yet.", detail: error.message });
      }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/chat") {
      const body = await readBody(req);
      if (typeof body.prompt !== "string" || !body.prompt.trim()) return send(res, 400, { error: "A non-empty prompt is required." });
      if (body.prompt.length > 20000) return send(res, 413, { error: "Prompt is too long (maximum 20,000 characters)." });
      const result = await ollama("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          prompt: body.prompt.trim(),
          stream: false
        })
      });
      return send(res, 200, { response: result.response || "", model: result.model || OLLAMA_MODEL, done: Boolean(result.done), provider: "self-hosted-local" });
    }
    // Video generation is deliberately not routed to an outside provider.
    // A local video-generation engine will be added after the owner's GPU server is ready.
    if (req.method === "POST" && (url.pathname === "/api/movie/quote" || url.pathname === "/api/movie/generate")) {
      return send(res, 503, { error: "Self-hosted video engine is not installed yet. No external AI API is called and no paid job was submitted.", provider: "self-hosted-local", ready: false });
    }
    const statusMatch = url.pathname.match(/^\/api\/movie\/status\/([a-zA-Z0-9_-]+)$/);
    if (req.method === "GET" && statusMatch) {
      return send(res, 503, { error: "Local video job tracking will be enabled with the self-hosted video engine." });
    }
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      const page = fs.readFileSync(FRONTEND_FILE, "utf8");
      return send(res, 200, page, "text/html; charset=utf-8");
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    return send(res, 500, { error: error.message || "Server error" });
  }
});
server.listen(PORT, "0.0.0.0", () => console.log(`Universal self-hosted AI backend listening on port ${PORT}`));
