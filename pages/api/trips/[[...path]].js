// Proxies detailer trip requests (/api/trips, /api/trips/:id/start, ...) to the API.
// Same base-URL rules as pages/api/location.js.
const API_BASE_URL =
  process.env.API_BASE_URL ||
  (process.env.NODE_ENV === "development"
    ? "http://127.0.0.1:4100"
    : "https://applyingpressure-api-production.up.railway.app");

const ACTIONS = ["start", "arrived", "stop", "complete"];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const parts = Array.isArray(req.query.path) ? req.query.path : [];

  // Only the routes the detailer page uses: [] (list) or [id, action].
  const isList = parts.length === 0 && req.method === "GET";
  const isAction =
    parts.length === 2 && /^\d+$/.test(parts[0]) && ACTIONS.includes(parts[1]) && req.method === "POST";
  if (!isList && !isAction) return res.status(404).json({ error: "Not found" });

  try {
    const headers = { "Content-Type": "application/json" };
    if (typeof req.headers["x-admin-key"] === "string") headers["x-admin-key"] = req.headers["x-admin-key"];
    const response = await fetch(`${API_BASE_URL}/trips${parts.length ? "/" + parts.join("/") : ""}`, {
      method: req.method,
      headers,
      body: req.method === "POST" ? JSON.stringify(req.body || {}) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    res.status(response.status).json(data);
  } catch (error) {
    console.error("Trips proxy error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
}
