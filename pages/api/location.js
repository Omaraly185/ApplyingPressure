// Proxies detailer-location requests to the API (same pattern as events.js).
// In development this defaults to the local test API (see TRACKING.md in the
// API repo: `npm run dev:location`), so tracking can be tried without deploying.
// Set API_BASE_URL to point anywhere else.
const API_BASE_URL =
  process.env.API_BASE_URL ||
  (process.env.NODE_ENV === "development"
    ? "http://127.0.0.1:4100"
    : "https://applyingpressure-api-production.up.railway.app");

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", ["GET", "POST", "DELETE"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  try {
    const url = new URL(`${API_BASE_URL}/location`);
    if (req.method === "GET" && typeof req.query.t === "string") {
      url.searchParams.set("t", req.query.t);
    }

    const headers = { "Content-Type": "application/json" };
    if (typeof req.headers["x-admin-key"] === "string") {
      headers["x-admin-key"] = req.headers["x-admin-key"];
    }

    const response = await fetch(url, {
      method: req.method,
      headers,
      body: req.method === "POST" ? JSON.stringify(req.body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    res.status(response.status).json(data);
  } catch (error) {
    console.error("Location proxy error:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
}
