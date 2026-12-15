# Live detailer tracking (website side)

Written for: developers working on the website. The full feature description,
API reference, data model, privacy notes and deployment steps are in
`TRACKING.md` in the API repo (`ApplyingPressure-API`). This page covers the
pieces that live in this repo.

## What the feature does

Each booking has its own private link, `/track?t=<token>`. When the detailer
taps **I'm on my way** for a job on `/detailer`, that customer's link shows a
live map with the detailer's car, the destination, the driving route and an
ETA. Before the trip it says the detailer hasn't left (with the appointment
time); after arrival it says they've arrived. One customer never sees another's
trip.

## Files

| file | role |
| ---- | ---- |
| `pages/detailer.js` | Detailer phone page. Key entry, today's jobs (`GET /api/trips`), per-job **I'm on my way** (address search, must pick a result), **Arrived**, **Stop trip**, **Mark done**, **Copy customer link**, **Resume sharing**. Runs GPS (`watchPosition`), a heartbeat that re-sends the last fix, and screen Wake Lock. Localhost-only **Simulate location** button for testing |
| `pages/track.js` | Customer page. Polls `/api/location?t=`, shows the state screens (scheduled / waiting / live / arrived / ended / invalid), Leaflet map in a graphite style, car pin rotated by heading, destination pin, OSRM route and ETA, Apple/Google Maps buttons with a traffic disclaimer |
| `pages/api/location.js` | Proxy for `GET/POST/DELETE /location` (forwards `t` and `x-admin-key`) |
| `pages/api/trips/[[...path]].js` | Proxy for `GET /trips` and `POST /trips/:id/{start,arrived,stop,complete}` only. The double-bracket name is required so `/api/trips` (no sub-path) matches |
| `pages/api/geocode.js` | Address search: Photon with query variants and de-duplication, U.S. Census fallback when a house number isn't in OSM, per-IP rate limit, generic User-Agent |
| `pages/_app.js` | imports `leaflet/dist/leaflet.css` (global CSS must be imported here) |
| `package.json` / `yarn.lock` | adds `leaflet` |

All proxies use `API_BASE_URL` if set; otherwise `http://127.0.0.1:4100` in
development (the local test API) and the Railway API in production.

## Behaviour worth knowing

- **Phone pacing.** The phone sends every 30 s while the customer has their link
  open and every 2 min otherwise; the API tells it which via the `sendEveryMs`
  reply. It sends nothing unless a trip is on the way (the API answers 409 and
  the page stops sharing).
- **Customer polling.** 15 s while live, 30 s before the trip, 60 s after
  arrival, none while the tab is hidden (so a hidden tab doesn't speed up the
  phone). It refreshes immediately when the tab becomes visible.
- **Wrong key / ended trip.** A 401 returns the detailer to the key screen; a
  409 stops sharing with a message.
- **Address must be picked from the list.** The destination is always
  something maps can find. Results starting with the typed house number are
  sorted first. Editing the text clears the pick.
- **Graphite map.** Standard OSM tiles with
  `filter: invert(1) grayscale(1) brightness(0.85) contrast(1.1)`.
- **Traffic.** The ETA has no live traffic; the page says so and links to Apple
  and Google Maps, which do.
- Both pages are `noindex`.

## Trying it locally

1. In the API repo: `npm run dev:location` (port 4100, key `test-key`, prints
   three demo customer links).
2. In this repo: `yarn dev`.
3. Open `http://localhost:3000/detailer`, enter `test-key`, tap **I'm on my way**
   on a job, pick the address, **Start trip** (or **Simulate location** on a
   laptop without GPS).
4. Open that job's customer link (**Copy customer link**) in another tab.

Don't run a second `next dev` in the same project folder at the same time; it
corrupts `.next`. If that happens: stop the server, `rm -rf .next`, `yarn dev`.

## Not yet verified

Real phones outdoors (GPS, screen lock, iOS vs Android), Apple/Google Maps
links on phones, and Photon/Census/OSRM behaviour under real load.
