import React, { useEffect, useRef, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";

const POLL_MS = 15000; // the phone reports every 30s while watched, so asking more often adds nothing
// Slower while there's nothing moving to watch: before the trip starts, and after arrival.
const MIN_GAP_MS = { scheduled: 30000, arrived: 60000, done: 60000 };
const DEFAULT_CENTER = [40.7357, -73.9564]; // Astoria, until the first fix arrives

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)} min ago`;
}

export default function Track() {
  const router = useRouter();
  const token = typeof router.query.t === "string" ? router.query.t : null;

  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const destMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const lastRouteAtRef = useRef(0);
  const [route, setRoute] = useState(null); // { minutes, miles }
  const leafletRef = useRef(null);
  const followRef = useRef(true);
  const firstFixRef = useRef(true);

  const [state, setState] = useState("loading"); // loading | scheduled | live | waiting | arrived | done | denied | error
  const [appointmentAt, setAppointmentAt] = useState(null);
  const stateRef = useRef("loading");
  const lastFetchRef = useRef(0);
  const [fix, setFix] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [follow, setFollow] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapEl.current || mapRef.current) return;
      leafletRef.current = L;
      const map = L.map(mapEl.current, { zoomControl: true }).setView(DEFAULT_CENTER, 11);
      const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      // Graphite dark map: invert the standard tiles and drop the colour in the
      // browser (no extra provider needed).
      tiles.getContainer().style.filter = "invert(1) grayscale(1) brightness(0.85) contrast(1.1)";
      // Stop auto-follow once the viewer drags the map themselves.
      map.on("dragstart", () => {
        followRef.current = false;
        setFollow(false);
      });
      mapRef.current = map;
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Poll the API.
  useEffect(() => {
    if (!router.isReady) return;
    let stop = false;
    const tick = async (force = false) => {
      if (document.hidden) return; // nobody is looking, so don't ask (and don't speed the phone up)
      const gap = MIN_GAP_MS[stateRef.current] || 0;
      if (!force && Date.now() - lastFetchRef.current < gap - 500) return;
      lastFetchRef.current = Date.now();
      try {
        const res = await fetch(`/api/location${token ? `?t=${encodeURIComponent(token)}` : ""}`);
        if (stop) return;
        if (res.status === 401) return setState("denied");
        if (!res.ok) return setState("error");
        const data = await res.json();
        if (data.state === "on_the_way" && data.sharing) {
          setFix(data);
          setState("live");
        } else {
          setFix(null);
          if (data.state === "scheduled") setAppointmentAt(data.appointmentAt);
          setState(
            { scheduled: "scheduled", on_the_way: "waiting", arrived: "arrived", done: "done" }[data.state] || "error",
          );
        }
      } catch (e) {
        if (!stop) setState("error");
      }
    };
    tick();
    const id = setInterval(tick, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) tick(true); // catch up the moment the tab is looked at again
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router.isReady, token]);

  // Move the pin when a new fix arrives.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!fix || !L || !map || !mapReady) return;
    const pos = [fix.lat, fix.lng];

    if (!markerRef.current) {
      // Top-down gray sedan (Civic/Accord style), nose pointing up; rotated to the direction of travel.
      const icon = L.divIcon({
        className: "",
        iconSize: [52, 52],
        iconAnchor: [26, 26],
        html: `<div class="car-pin" style="width:52px;height:52px;transition:transform .5s linear;filter:drop-shadow(0 3px 5px rgba(0,0,0,.7))">
          <div style="position:absolute;left:8px;top:8px;width:36px;height:36px;border-radius:50%;background:rgba(10,155,230,.35);animation:carPulse 1.8s ease-out infinite"></div>
          <svg viewBox="0 0 52 52" width="52" height="52" style="position:relative">
            <defs>
              <linearGradient id="carBody" x1="0" x2="1">
                <stop offset="0" stop-color="#6d737a"/><stop offset=".45" stop-color="#b9bec4"/><stop offset=".55" stop-color="#b9bec4"/><stop offset="1" stop-color="#6d737a"/>
              </linearGradient>
              <linearGradient id="carGlass" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#2b3945"/><stop offset="1" stop-color="#11181f"/>
              </linearGradient>
            </defs>
            <!-- wheels -->
            <rect x="9" y="9" width="5" height="10" rx="2" fill="#0d0d0d"/><rect x="38" y="9" width="5" height="10" rx="2" fill="#0d0d0d"/>
            <rect x="9" y="33" width="5" height="10" rx="2" fill="#0d0d0d"/><rect x="38" y="33" width="5" height="10" rx="2" fill="#0d0d0d"/>
            <!-- mirrors -->
            <path d="M12 19 L8.5 20.5 L9 23 L12.5 22.5 Z" fill="#8e949b"/><path d="M40 19 L43.5 20.5 L43 23 L39.5 22.5 Z" fill="#8e949b"/>
            <!-- body: sedan with short hood and trunk -->
            <path d="M26 2.5 C34 2.5 38.5 6.5 38.5 14 L39 37 C39 44.5 34.5 49.5 26 49.5 C17.5 49.5 13 44.5 13 37 L13.5 14 C13.5 6.5 18 2.5 26 2.5 Z" fill="url(#carBody)" stroke="#e9ecef" stroke-width="1.4"/>
            <!-- hood crease -->
            <path d="M22 5 L22 13 M30 5 L30 13" stroke="#8e949b" stroke-width=".9" fill="none"/>
            <!-- windscreen, roof, rear window -->
            <path d="M16.5 17.5 Q26 13.5 35.5 17.5 L34.2 24 Q26 22 17.8 24 Z" fill="url(#carGlass)"/>
            <rect x="17.8" y="24" width="16.4" height="9" rx="1.5" fill="#a4aab1"/>
            <path d="M17.8 33 Q26 31.2 34.2 33 L33 38.2 Q26 40 19 38.2 Z" fill="url(#carGlass)"/>
            <!-- glass glint -->
            <path d="M20 18.2 L24 17.6" stroke="#6c7f90" stroke-width="1" stroke-linecap="round"/>
            <!-- slim LED headlights -->
            <path d="M15.5 8 L21 6.2 L21 8 L15.3 10 Z" fill="#f4f7ff"/><path d="M36.5 8 L31 6.2 L31 8 L36.7 10 Z" fill="#f4f7ff"/>
            <!-- full-width tail light bar -->
            <path d="M16 45.2 Q26 47.2 36 45.2 L36 43.4 Q26 45.2 16 43.4 Z" fill="#e0242b"/>
          </svg></div>`,
      });
      markerRef.current = L.marker(pos, { icon, keyboard: false }).addTo(map);
      circleRef.current = L.circle(pos, {
        radius: fix.accuracy || 20,
        color: "#0a9be6",
        weight: 1,
        fillOpacity: 0.1,
      }).addTo(map);
    } else {
      markerRef.current.setLatLng(pos);
      circleRef.current.setLatLng(pos).setRadius(fix.accuracy || 20);
    }

    // Turn the car toward the direction of travel (only when moving).
    const carEl = markerRef.current.getElement()?.querySelector(".car-pin");
    if (carEl) {
      if (typeof fix.heading === "number" && fix.speed > 0.5) carEl.dataset.h = fix.heading;
      carEl.style.transform = `rotate(${carEl.dataset.h || 0}deg)`;
    }

    // Destination pin.
    const dest = fix.destination;
    if (dest && !destMarkerRef.current) {
      const destIcon = L.divIcon({
        className: "",
        iconSize: [22, 22],
        iconAnchor: [11, 11],
        html: '<div style="width:22px;height:22px;border-radius:4px;background:#2ecc71;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
      });
      destMarkerRef.current = L.marker([dest.lat, dest.lng], { icon: destIcon, keyboard: false }).addTo(map);
    } else if (dest) {
      destMarkerRef.current.setLatLng([dest.lat, dest.lng]);
    } else if (destMarkerRef.current) {
      map.removeLayer(destMarkerRef.current);
      destMarkerRef.current = null;
    }

    if (firstFixRef.current) {
      if (dest) map.fitBounds([pos, [dest.lat, dest.lng]], { padding: [60, 60], maxZoom: 16 });
      else map.setView(pos, 16);
      firstFixRef.current = false;
    } else if (followRef.current) {
      map.panTo(pos);
    }
  }, [fix, mapReady]);

  // Driving route and time from the detailer to the destination. Uses the free
  // OSRM demo server (no key), re-checked at most every 30s to stay polite.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !mapReady) return;
    const dest = fix && fix.destination;
    if (!dest) {
      if (routeLineRef.current) {
        map.removeLayer(routeLineRef.current);
        routeLineRef.current = null;
      }
      setRoute(null);
      return;
    }
    if (Date.now() - lastRouteAtRef.current < 30000) return;
    lastRouteAtRef.current = Date.now();
    (async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${fix.lng},${fix.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
        const data = await (await fetch(url)).json();
        const r = data.routes && data.routes[0];
        if (!r || !mapRef.current) return;
        const latlngs = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        if (routeLineRef.current) routeLineRef.current.setLatLngs(latlngs);
        else routeLineRef.current = L.polyline(latlngs, { color: "#0a9be6", weight: 5, opacity: 0.8 }).addTo(map);
        setRoute({ minutes: Math.max(1, Math.round(r.duration / 60)), miles: r.distance / 1609.344 });
      } catch (e) {
        /* keep showing the last route; try again in 30s */
      }
    })();
  }, [fix, mapReady]);

  // Remove the pin when sharing stops, and re-centre on the next start.
  useEffect(() => {
    if (state !== "live" && markerRef.current && mapRef.current) {
      mapRef.current.removeLayer(markerRef.current);
      mapRef.current.removeLayer(circleRef.current);
      markerRef.current = null;
      circleRef.current = null;
      if (destMarkerRef.current) mapRef.current.removeLayer(destMarkerRef.current);
      destMarkerRef.current = null;
      if (routeLineRef.current) mapRef.current.removeLayer(routeLineRef.current);
      routeLineRef.current = null;
      lastRouteAtRef.current = 0;
      setRoute(null);
      firstFixRef.current = true;
    }
  }, [state]);

  // Tick for the "updated Xs ago" label.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const recenter = () => {
    followRef.current = true;
    setFollow(true);
    if (fix && mapRef.current) mapRef.current.setView([fix.lat, fix.lng], 16);
  };

  // Links that open the trip in Apple Maps / Google Maps, which show live traffic.
  // With a destination: route from the detailer to it. Without one: directions to
  // the detailer's current position. Built from the latest position, so tapping
  // opens where the detailer is now (the opened map does not keep updating).
  const mapsLinks = (() => {
    if (!fix) return null;
    const here = `${fix.lat},${fix.lng}`;
    const dest = fix.destination ? `${fix.destination.lat},${fix.destination.lng}` : null;
    return dest
      ? {
          apple: `https://maps.apple.com/?saddr=${here}&daddr=${dest}&dirflg=d`,
          google: `https://www.google.com/maps/dir/?api=1&origin=${here}&destination=${dest}&travelmode=driving`,
        }
      : {
          apple: `https://maps.apple.com/?daddr=${here}&dirflg=d`,
          google: `https://www.google.com/maps/dir/?api=1&destination=${here}&travelmode=driving`,
        };
  })();

  // Positions can be minutes old when the phone only checks in occasionally.
  const ageMs = fix ? now - new Date(fix.updatedAt).getTime() : 0;
  const stale = Boolean(fix) && ageMs > 90 * 1000;

  const message = {
    loading: ["Loading…", ""],
    live: [
      stale
        ? "Waiting for the detailer's latest location"
        : route
          ? `Your detailer is about ${route.minutes} min away`
          : "Your detailer is on the way",
      stale
        ? `Last known position, updated ${ago(ageMs)}. This page refreshes by itself.`
        : fix
        ? `${route ? `${route.miles.toFixed(1)} mi · ` : ""}${fix.destination?.label ? `Heading to ${fix.destination.label} · ` : ""}Location updated ${ago(now - new Date(fix.updatedAt).getTime())}`
        : "",
    ],
    scheduled: [
      "Your detailer hasn't left yet",
      appointmentAt
        ? `Your appointment is ${new Date(appointmentAt).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}. This page updates by itself when they're on the way.`
        : "This page updates by itself when they're on the way.",
    ],
    waiting: ["Your detailer is on the way", "Waiting for their first location update. This page refreshes by itself."],
    arrived: ["Your detailer has arrived", "Thanks for choosing Applying Pressure Mobile Detailing."],
    done: ["This trip has ended", "Thanks for choosing Applying Pressure Mobile Detailing."],
    denied: ["This tracking link isn't valid", "Please use the link from your appointment message."],
    error: ["Can't reach the tracker", "Retrying…"],
  }[state];

  return (
    <>
      <Head>
        <title>Track your detailer | Applying Pressure</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <style>{`@keyframes carPulse{0%{transform:scale(.8);opacity:.9}100%{transform:scale(1.9);opacity:0}}`}</style>
      <div style={{ position: "fixed", inset: 0, background: "#111" }}>
        <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />
        {state !== "live" && <div style={{ position: "absolute", inset: 0, background: "#111", zIndex: 900 }} />}
        <div
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            ...(state === "live" ? { bottom: 24 } : { top: "40%" }),
            zIndex: 1000,
            maxWidth: 420,
            margin: "0 auto",
            padding: "14px 16px",
            borderRadius: 14,
            background: "rgba(17,17,17,.92)",
            color: "#fff",
            fontFamily: "system-ui, sans-serif",
            boxShadow: "0 4px 18px rgba(0,0,0,.4)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: state === "live" || state === "arrived" ? "#2ecc71" : state === "scheduled" || state === "done" ? "#888" : "#e67e22",
              }}
            />
            {message[0]}
          </div>
          {message[1] && <div style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>{message[1]}</div>}
          {state === "live" && mapsLinks && (
            <>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                {[
                  ["Apple Maps", mapsLinks.apple],
                  ["Google Maps", mapsLinks.google],
                ].map(([label, href]) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      flex: 1,
                      textAlign: "center",
                      padding: "9px 10px",
                      borderRadius: 999,
                      border: "1px solid #3a3a3a",
                      background: "#1e1e1e",
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    Open in {label}
                  </a>
                ))}
              </div>
              <div style={{ fontSize: 11, opacity: 0.6, marginTop: 8 }}>
                Live traffic isn&apos;t included in the time shown on this map. Open Apple Maps or Google Maps for
                current traffic.
              </div>
            </>
          )}
          {state === "live" && !follow && (
            <button
              onClick={recenter}
              style={{
                marginTop: 10,
                padding: "8px 14px",
                borderRadius: 999,
                border: 0,
                background: "#0a9be6",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Re-center on detailer
            </button>
          )}
        </div>
      </div>
    </>
  );
}
