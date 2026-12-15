// Address autocomplete for the detailer page.
//
// Uses Photon (https://photon.komoot.io), a free OpenStreetMap-based geocoder
// built for search-as-you-type. No key needed. (OpenStreetMap's own Nominatim
// server does NOT allow autocomplete, so it is not used here.)
//
// This is a shared public service with fair-use limits and no uptime promise.
// For heavier use, point GEOCODER_URL at a Photon-compatible service or swap
// the provider inside this one file.
const PHOTON_URL = process.env.GEOCODER_URL || "https://photon.komoot.io/api/";

// Nudge results toward the service area (NYC / Long Island / NJ).
const BIAS = { lat: 40.73, lon: -73.95 };

// Small per-IP limit so this endpoint can't be used as a free relay.
const MAX_PER_MINUTE = 40;
const recent = new Map();
function limited(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 60000);
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > MAX_PER_MINUTE;
}

// Why a feature would be dropped (null = keep). Shared with the debug view.
function dropReason(f) {
  const p = f && f.properties;
  const c = f && f.geometry && f.geometry.coordinates;
  if (!p || !c) return "no data";
  if (p.countrycode !== "US") return `not in the US (${p.countrycode || "?"})`;
  if (!(p.housenumber && p.street ? true : p.street || p.name)) return "no street or name";
  if (!(p.city || p.town || p.village || p.district || p.county)) return "no city/town/district";
  return null;
}

// Turn a Photon feature into { label, lat, lng, exact } or null.
function toResult(f) {
  if (dropReason(f)) return null;
  const p = f.properties;
  const c = f.geometry.coordinates;

  const line1 = p.housenumber && p.street ? `${p.housenumber} ${p.street}` : p.street || p.name;
  const place = p.city || p.town || p.village || p.district || p.county;

  const stateZip = [p.state, p.postcode].filter(Boolean).join(" ");
  return {
    label: [line1, place, stateZip].filter(Boolean).join(", "),
    lat: c[1],
    lng: c[0],
    exact: Boolean(p.housenumber && p.street), // false = street only, no house number
  };
}

// Different ways of reading what was typed, tried in order until one finds
// something. The free data treats all of NYC as "New York", so neighbourhood
// names ("Jackson Heights") and apartment numbers ("Apt 4B") make a search
// return nothing. Dropping them still finds the street address.
function variants(q) {
  const out = [q];
  const noUnit = q
    .replace(/\b(apt|apartment|unit|suite|ste|fl|floor|rm|room)\b\.?\s*#?\s*[\w-]+/gi, " ")
    .replace(/#\s*[\w-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (noUnit && noUnit !== q) out.push(noUnit);
  const words = (noUnit || q).replace(/,/g, " ").split(/\s+/).filter(Boolean);
  for (let n = words.length - 1; n >= 3 && out.length < 4; n--) out.push(words.slice(0, n).join(" "));
  return [...new Set(out)];
}

async function photon(q) {
  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "20"); // duplicates are common, so ask for plenty
  url.searchParams.set("lang", "en");
  url.searchParams.set("lat", String(BIAS.lat));
  url.searchParams.set("lon", String(BIAS.lon));
  const upstream = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "address-lookup/1.0" },
    signal: AbortSignal.timeout(6000),
  });
  if (!upstream.ok) throw new Error(`geocoder HTTP ${upstream.status}`);
  return (await upstream.json()).features || [];
}

// Fallback for US street addresses the OpenStreetMap data doesn't have: the U.S.
// Census Bureau's free geocoder (official address ranges, no key). Too slow for
// search-as-you-type, so it runs once, and only when the house number typed
// has no match in the main results.
const CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

const titleCase = (t) => t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

function wantsCensus(q, results) {
  const m = q.match(/^\s*(\d[\d-]*)\s+([A-Za-z0-9]+)/);
  if (!m) return false; // no house number typed
  const num = m[1].toLowerCase();
  const street = m[2].toLowerCase();
  return !results.some((r) => {
    const label = r.label.toLowerCase();
    return r.exact && label.startsWith(`${num} `) && label.includes(street);
  });
}

async function census(q) {
  const url = new URL(CENSUS_URL);
  url.searchParams.set("address", q);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const upstream = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "address-lookup/1.0" },
    signal: AbortSignal.timeout(5000),
  });
  if (!upstream.ok) return null;
  const match = (await upstream.json())?.result?.addressMatches?.[0];
  if (!match || !match.coordinates || !match.matchedAddress) return null;
  const [line1, city, state, zip] = match.matchedAddress.split(",").map((x) => x.trim());
  return {
    label: [titleCase(line1), city && titleCase(city), [state, zip].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", "),
    lat: match.coordinates.y,
    lng: match.coordinates.x,
    exact: true,
    source: "census",
  };
}

function clean(features) {
  const seen = new Set();
  return features
    .map(toResult)
    .filter(Boolean)
    .filter((r) => (seen.has(r.label) ? false : seen.add(r.label)))
    .sort((a, b) => Number(b.exact) - Number(a.exact)) // house-level matches first
    .slice(0, 6);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120) : "";
  if (q.length < 3) return res.status(200).json({ results: [] });

  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").toString().split(",")[0].trim();
  if (limited(ip)) return res.status(429).json({ error: "Too many searches, slow down." });

  try {
    // Development only: /api/geocode?q=...&debug=1 shows everything the geocoder
    // returned for exactly what was typed, and why each result was kept or dropped.
    if (process.env.NODE_ENV === "development" && req.query.debug === "1") {
      const features = await photon(q);
      return res.status(200).json({
        returned: features.length,
        features: features.map((f) => {
          const p = f.properties || {};
          return {
            kept: !dropReason(f),
            why_dropped: dropReason(f),
            name: p.name, housenumber: p.housenumber, street: p.street, city: p.city,
            district: p.district, state: p.state, postcode: p.postcode,
            type: p.type, osm_key: p.osm_key, osm_value: p.osm_value,
          };
        }),
      });
    }

    let results = [];
    let matchedQuery = q;
    for (const v of variants(q)) {
      results = clean(await photon(v));
      if (results.length) {
        matchedQuery = v;
        break;
      }
    }

    if (wantsCensus(q, results)) {
      const found = await census(q).catch(() => null);
      if (found && !results.some((r) => r.label === found.label)) {
        results = [found, ...results].slice(0, 6);
      }
    }

    res.setHeader("Cache-Control", "public, max-age=60");
    res.status(200).json({ results, matchedQuery });
  } catch (error) {
    console.error("Geocode error:", error.message);
    res.status(502).json({ error: "Address search is unavailable" });
  }
}
