// Universal 3D Movie Studio v3.8 - secure one-scene Replicate adapter
// Node.js 18+ required. Keep REPLICATE_API_TOKEN only in the hosting provider's secret environment.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const TOKEN = process.env.REPLICATE_API_TOKEN || "";
const MODEL = "minimax/video-01";
const MODEL_PRICE_USD = 0.50; // Verify the provider's live price before confirming a paid job.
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
      if (raw.length > 2_000_000) { reject(new Error("Request too large")); req.destroy(); }
    });
    req.on("end", () => { try { resolve(JSON.parse(raw || "{}")); } catch { reject(new Error("Invalid JSON")); } });
    req.on("error", reject);
  });
}
async function replicate(pathname, options = {}) {
  const response = await fetch("https://api.replicate.com/v1" + pathname, {
    ...options,
    headers: { "Authorization": `Bearer ${TOKEN}`, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data.detail || data.title || data.error || `Replicate HTTP ${response.status}`));
  return data;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" });
    return res.end();
  }
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      return send(res, 200, { status: "ok", provider: "replicate", model: MODEL, tokenConfigured: Boolean(TOKEN), generationRequiresExplicitConfirmation: true });
    }
    if (req.method === "POST" && url.pathname === "/api/movie/quote") {
      const body = await readBody(req);
      if (body.model && body.model !== MODEL) return send(res, 400, { error: "Only minimax/video-01 is enabled for this one-scene test." });
      if (typeof body.prompt !== "string" || !body.prompt.trim()) return send(res, 400, { error: "A non-empty scene prompt is required." });
      return send(res, 200, { model: MODEL, priceUSD: MODEL_PRICE_USD, priceDisplay: "US$0.50 per output video (provider price; taxes/currency conversion may vary)", submitted: false, message: "Quote only. No prediction was created." });
    }
    if (req.method === "POST" && url.pathname === "/api/movie/generate") {
      if (!TOKEN) return send(res, 503, { error: "Backend has no REPLICATE_API_TOKEN configured. Add it only in the hosting provider's secret environment." });
      const body = await readBody(req);
      if (body.confirmedPaidGeneration !== true) return send(res, 402, { error: "Paid generation not confirmed. No prediction was created." });
      if (body.model && body.model !== MODEL) return send(res, 400, { error: "Only minimax/video-01 is enabled." });
      if (typeof body.prompt !== "string" || !body.prompt.trim()) return send(res, 400, { error: "A non-empty scene prompt is required." });
      const prediction = await replicate("/models/minimax/video-01/predictions", {
        method: "POST",
        headers: { "Prefer": "wait=1" },
        body: JSON.stringify({ input: { prompt: body.prompt.trim(), prompt_optimizer: true } })
      });
      return send(res, 200, { id: prediction.id, status: prediction.status, output: prediction.output || null, model: MODEL, urls: prediction.urls || {} });
    }
    const statusMatch = url.pathname.match(/^\/api\/movie\/status\/([a-zA-Z0-9_-]+)$/);
    if (req.method === "GET" && statusMatch) {
      if (!TOKEN) return send(res, 503, { error: "Backend token is not configured." });
      const prediction = await replicate("/predictions/" + encodeURIComponent(statusMatch[1]), { method: "GET" });
      return send(res, 200, { id: prediction.id, status: prediction.status, output: prediction.output || null, error: prediction.error || null, logs: prediction.logs || null });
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
server.listen(PORT, "0.0.0.0", () => console.log(`Universal 3D Movie Studio backend listening on ${PORT}`));
