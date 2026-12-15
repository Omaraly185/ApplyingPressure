import React, { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";

// Detailer's phone page. Shows today's jobs; tapping "I'm on my way" on a job
// starts a trip for THAT customer only. While the trip is on, the phone sends
// its GPS position (30 s while the customer is watching, every 2 min otherwise).
// Keep the page open with the screen on: phones pause location for background pages.
const SEND_EVERY_MS = 30 * 1000; // starting pace; the API adjusts it while sharing
const TICK_MS = 5000; // how often the page checks whether it is time to send (local only, no network)
const STATUS_LABEL = { scheduled: "Not left yet", on_the_way: "On the way", arrived: "Arrived", completed: "Done" };
const STATUS_COLOR = { scheduled: "#888", on_the_way: "#0a9be6", arrived: "#2a6", completed: "#555" };

export default function Detailer() {
  const [key, setKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [startingId, setStartingId] = useState(null); // job whose destination is being chosen
  const [copiedId, setCopiedId] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [lastSent, setLastSent] = useState(null);
  const [accuracy, setAccuracy] = useState(null);

  const watchRef = useRef(null);
  const lastSendRef = useRef(0);
  const wakeRef = useRef(null);
  const keyRef = useRef("");
  const lastPosRef = useRef(null); // latest GPS fix, re-sent by the heartbeat
  const lastFixAtRef = useRef(0);
  const heartbeatRef = useRef(null);
  const simulatedRef = useRef(false);
  const sendEveryRef = useRef(SEND_EVERY_MS); // how often to report, set by the API
  const [isLocal, setIsLocal] = useState(false);
  const [address, setAddress] = useState("");
  const [destination, setDestination] = useState(null); // { lat, lng, label }
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const [matchedQuery, setMatchedQuery] = useState("");
  const [searchError, setSearchError] = useState("");
  const pickedRef = useRef(""); // label just chosen, so choosing it doesn't trigger another search
  const destRef = useRef(null);

  const authFetch = (path, method = "GET", body) =>
    fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "x-admin-key": keyRef.current },
      body: body ? JSON.stringify(body) : undefined,
    });

  const loadTrips = useCallback(async (k) => {
    if (k) keyRef.current = k;
    setLoading(true);
    try {
      const res = await authFetch("/api/trips");
      if (res.status === 401) {
        setAuthed(false);
        setError("Wrong key. Enter the detailer key and try again.");
        return false;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTrips(data.trips || []);
      setAuthed(true);
      setError("");
      return true;
    } catch (e) {
      setError("Couldn't load jobs. Check your connection and try again.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsLocal(["localhost", "127.0.0.1"].includes(window.location.hostname));
    const saved = localStorage.getItem("apd_detailer_key") || "";
    setKey(saved);
    if (saved) loadTrips(saved);
  }, [loadTrips]);

  const unlock = async () => {
    if (!key.trim()) return setError("Enter the key first.");
    keyRef.current = key.trim();
    if (await loadTrips(key.trim())) localStorage.setItem("apd_detailer_key", key.trim());
  };

  // Stops GPS and the heartbeat on this phone (does not tell the server).
  const stopLocal = () => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    clearInterval(heartbeatRef.current);
    lastPosRef.current = null;
    if (wakeRef.current) wakeRef.current.release().catch(() => {});
    wakeRef.current = null;
    setSharing(false);
    setStatus("");
    setLastSent(null);
  };

  const send = async (pos) => {
    lastSendRef.current = Date.now();
    try {
      const res = await authFetch("/api/location", "POST", {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        heading: pos.coords.heading,
        speed: pos.coords.speed,
      });
      if (res.status === 401) {
        stopLocal();
        setAuthed(false);
        setError("Wrong key. Enter the detailer key and try again.");
        return;
      }
      if (res.status === 409) {
        // The trip was ended somewhere else (or by tapping another job).
        stopLocal();
        setError("That trip is no longer on the way, so sharing stopped.");
        loadTrips();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      if (data.arrived) {
        stopLocal();
        setError("");
        loadTrips();
        return;
      }
      // The API says how often to report: fast while the customer has the map open.
      if (typeof data.sendEveryMs === "number" && data.sendEveryMs >= 1000) {
        sendEveryRef.current = data.sendEveryMs;
      }
      setError("");
      setLastSent(new Date());
      setStatus("Sharing your location");
    } catch (e) {
      setError("Couldn't reach the server. Will keep trying.");
    }
  };

  // Search as you type (through /api/geocode). The detailer has to pick a result
  // from the list, so the destination is always an address that maps can find.
  useEffect(() => {
    const q = address.trim();
    if (q.length < 3 || q === pickedRef.current) {
      setSuggestions([]);
      setSearching(false);
      setNoMatch(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error("geocode");
        const data = await res.json();
        // Photon ranks loosely, so put addresses starting with the typed house number first.
        const num = (q.match(/^\s*(\d[\d-]*)/) || [])[1];
        const results = (data.results || [])
          .map((r, i) => ({ r, i }))
          .sort((x, y) => {
            const hx = num && x.r.label.startsWith(num + " ") ? 0 : 1;
            const hy = num && y.r.label.startsWith(num + " ") ? 0 : 1;
            return hx - hy || x.i - y.i;
          })
          .map((o) => o.r);
        setSuggestions(results);
        setMatchedQuery(data.matchedQuery && data.matchedQuery !== q ? data.matchedQuery : "");
        setNoMatch(results.length === 0);
        setSearchError("");
        setListOpen(true);
      } catch (e) {
        if (e.name !== "AbortError") {
          setSuggestions([]);
          setNoMatch(false);
          setSearchError("Address search isn't available right now. Try again in a moment.");
        }
      }
      if (!ctrl.signal.aborted) setSearching(false);
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [address]);

  const onAddressChange = (e) => {
    const v = e.target.value;
    setAddress(v);
    setListOpen(true);
    // Editing the text after picking invalidates the earlier pick.
    if (destRef.current && v !== destRef.current.label) {
      destRef.current = null;
      pickedRef.current = "";
      setDestination(null);
    }
  };

  const pickAddress = (r) => {
    const dest = { lat: r.lat, lng: r.lng, label: r.label };
    pickedRef.current = r.label;
    destRef.current = dest;
    setDestination(dest);
    setAddress(r.label);
    setSuggestions([]);
    setListOpen(false);
    setNoMatch(false);
  };

  const clearDest = () => {
    destRef.current = null;
    pickedRef.current = "";
    setDestination(null);
    setAddress("");
    setSuggestions([]);
    setNoMatch(false);
  };

  const onPosition = (pos) => {
    lastPosRef.current = pos;
    lastFixAtRef.current = Date.now();
    setAccuracy(Math.round(pos.coords.accuracy));
    if (Date.now() - lastSendRef.current >= sendEveryRef.current) send(pos);
  };

  const onGeoError = (err) => {
    // Phones often stay silent while stationary. That is not an error as long
    // as we have a recent fix: the heartbeat keeps re-sending it.
    if ((err.code === 2 || err.code === 3) && Date.now() - lastFixAtRef.current < 5 * 60 * 1000) return;
    const detail = err.message ? ` (browser said: ${err.message})` : "";
    setError(
      err.code === 1
        ? "Location permission was denied. Allow location for this site in your browser settings."
        : err.code === 2
          ? `The device can't work out its position${detail}. On a laptop, check that location services are turned on for your browser (Mac: System Settings > Privacy & Security > Location Services), or try on a phone.`
          : `Timed out waiting for a GPS fix${detail}. Try moving somewhere with a clearer sky view.`,
    );
  };

  // Starts GPS (or the fake phone, localhost only) for a trip the server already
  // has on the way.
  const beginSharing = async (simulate) => {
    if (!simulate && !navigator.geolocation) return setError("This browser doesn't support location.");
    lastSendRef.current = 0;
    sendEveryRef.current = SEND_EVERY_MS;
    simulatedRef.current = simulate;
    if (simulate) {
      lastPosRef.current = {
        coords: { latitude: 40.7644, longitude: -73.9235, accuracy: 15, heading: null, speed: null },
      };
      lastFixAtRef.current = Date.now();
      setAccuracy(15);
      send(lastPosRef.current);
    } else {
      watchRef.current = navigator.geolocation.watchPosition(onPosition, onGeoError, {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 30000,
      });
    }
    // Heartbeat: a parked phone stops reporting new positions, but the customer
    // must still see the detailer as live, so re-send the last known fix.
    heartbeatRef.current = setInterval(() => {
      if (simulatedRef.current && lastPosRef.current) {
        lastPosRef.current = {
          coords: {
            ...lastPosRef.current.coords,
            latitude: lastPosRef.current.coords.latitude + 0.00008,
            longitude: lastPosRef.current.coords.longitude + 0.00006,
          },
        };
        lastFixAtRef.current = Date.now();
      }
      if (lastPosRef.current && Date.now() - lastSendRef.current >= sendEveryRef.current - 500) {
        send(lastPosRef.current);
      }
    }, TICK_MS);
    setSharing(true);
    setStatus("Getting your location…");
    try {
      if (navigator.wakeLock) wakeRef.current = await navigator.wakeLock.request("screen");
    } catch (e) {
      /* best effort */
    }
  };

  const openStart = (job) => {
    setStartingId(job.id);
    destRef.current = null;
    pickedRef.current = "";
    setDestination(null);
    setSuggestions([]);
    setNoMatch(false);
    setSearchError("");
    setAddress(job.address || ""); // pre-filled; the search below finds matching addresses
    setListOpen(true);
    setError("");
  };

  const startTrip = async (job, simulate = false) => {
    if (!destRef.current) return setError("Pick the customer's address from the list first.");
    setError("");
    try {
      const res = await authFetch(`/api/trips/${job.id}/start`, "POST", { destination: destRef.current });
      if (res.status === 401) {
        setAuthed(false);
        return setError("Wrong key. Enter the detailer key and try again.");
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      return setError("Couldn't start the trip. Check your connection and try again.");
    }
    stopLocal(); // in case another trip was being shared
    setStartingId(null);
    await loadTrips();
    beginSharing(simulate);
  };

  const resumeSharing = (simulate = false) => beginSharing(simulate);

  const finish = async (job, action) => {
    stopLocal();
    setStartingId(null);
    try {
      const res = await authFetch(`/api/trips/${job.id}/${action}`, "POST");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setError("");
    } catch (e) {
      setError("Couldn't update that job. Check your connection and try again.");
    }
    loadTrips();
  };

  const copyLink = async (job) => {
    const url = `${window.location.origin}/track?t=${job.token}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch (e) {
      window.prompt("Copy this customer link:", url);
    }
    setCopiedId(job.id);
    setTimeout(() => setCopiedId((id) => (id === job.id ? null : id)), 2000);
  };

  // Re-take the screen lock when the page becomes visible again.
  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState === "visible" && sharing && navigator.wakeLock) {
        try {
          wakeRef.current = await navigator.wakeLock.request("screen");
        } catch (e) {
          /* ignore */
        }
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [sharing]);

  useEffect(
    () => () => {
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      clearInterval(heartbeatRef.current);
    },
    [],
  );

  const btn = (bg, extra = {}) => ({
    padding: "10px 16px",
    fontSize: 15,
    fontWeight: 700,
    borderRadius: 999,
    border: 0,
    color: "#fff",
    background: bg,
    cursor: "pointer",
    ...extra,
  });
  const ghost = { padding: "8px 14px", fontSize: 13, borderRadius: 999, border: "1px solid #666", background: "transparent", color: "#ccc", cursor: "pointer" };
  const timeOf = (d) => new Date(d).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <Head>
        <title>Detailer | Applying Pressure</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <main style={{ minHeight: "100vh", background: "#111", color: "#fff", fontFamily: "system-ui, sans-serif", padding: 20, display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
        <h1 style={{ fontSize: 24, margin: "8px 0 0" }}>Today&apos;s jobs</h1>

        {!authed && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
            <p style={{ opacity: 0.75, maxWidth: 320, margin: 0, textAlign: "center" }}>Enter the detailer key to see your jobs.</p>
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && unlock()}
              placeholder="Detailer key"
              autoComplete="off"
              style={{ padding: 12, borderRadius: 10, border: "1px solid #444", background: "#222", color: "#fff", width: 260 }}
            />
            <button onClick={unlock} style={btn("#0a9be6")}>Show my jobs</button>
          </div>
        )}

        {authed && (
          <div style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 12 }}>
            {trips.length === 0 && <p style={{ opacity: 0.7, textAlign: "center" }}>No jobs in the next day and a half.</p>}
            {trips.map((job) => {
              const active = job.status === "on_the_way";
              const starting = startingId === job.id;
              return (
                <section key={job.id} style={{ background: "#1c1c1c", border: `1px solid ${active ? "#0a9be6" : "#333"}`, borderRadius: 14, padding: 14, textAlign: "left" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <strong>{timeOf(job.dateTime)}</strong>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: STATUS_COLOR[job.status] || "#555" }}>
                      {STATUS_LABEL[job.status] || job.status}
                    </span>
                  </div>
                  <div style={{ marginTop: 6 }}>{job.name}</div>
                  <div style={{ fontSize: 13, opacity: 0.75 }}>{job.service}</div>
                  <div style={{ fontSize: 13, opacity: 0.75 }}>{job.address || "No address on file"}</div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                    {job.status === "scheduled" && !starting && (
                      <button onClick={() => openStart(job)} style={btn("#0a9be6")}>I&apos;m on my way</button>
                    )}
                    {active && !sharing && (
                      <button onClick={() => resumeSharing(false)} style={btn("#0a9be6")}>Resume sharing</button>
                    )}
                    {active && (
                      <>
                        <button onClick={() => finish(job, "arrived")} style={btn("#2a6")}>Arrived</button>
                        <button onClick={() => finish(job, "stop")} style={btn("#d9534f")}>Stop trip</button>
                      </>
                    )}
                    {job.status === "arrived" && (
                      <button onClick={() => finish(job, "complete")} style={btn("#2a6")}>Mark done</button>
                    )}
                    {job.status === "arrived" && (
                      <button onClick={() => finish(job, "stop")} style={ghost}>Undo</button>
                    )}
                    <button onClick={() => copyLink(job)} style={ghost}>{copiedId === job.id ? "Copied!" : "Copy customer link"}</button>
                  </div>

                  {active && sharing && (
                    <div style={{ marginTop: 10, fontSize: 13, opacity: 0.8 }}>
                      <div style={{ fontWeight: 600 }}>{status}</div>
                      {accuracy !== null && <div>GPS accuracy about {accuracy} m</div>}
                      {lastSent && <div>Last sent {lastSent.toLocaleTimeString()}</div>}
                    </div>
                  )}

                  {starting && (
                    <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontSize: 13, opacity: 0.8 }}>Pick the customer&apos;s address so the map and arrival work:</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
          <div style={{ position: "relative" }}>
            <input
              type="text"
              value={address}
              onChange={onAddressChange}
              onFocus={() => setListOpen(true)}
              onBlur={() => setListOpen(false)}
              onKeyDown={(e) => e.key === "Escape" && setListOpen(false)}
              placeholder="Where are you going? Start typing an address"
              autoComplete="off"
              role="combobox"
              aria-expanded={listOpen && suggestions.length > 0}
              aria-autocomplete="list"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: 12,
                borderRadius: 10,
                border: `1px solid ${destination ? "#2a6" : "#444"}`,
                background: "#222",
                color: "#fff",
              }}
            />
            {listOpen && suggestions.length > 0 && (
              <ul
                role="listbox"
                onMouseDown={(e) => e.preventDefault()} /* keep focus so the tap registers */
                style={{
                  // In normal flow (not floating) so it never covers the Start/Stop buttons.
                  margin: "4px 0 0",
                  padding: 0,
                  listStyle: "none",
                  background: "#222",
                  border: "1px solid #444",
                  borderRadius: 10,
                  overflow: "hidden",
                  textAlign: "left",
                }}
              >
                {suggestions.map((r) => (
                  <li key={`${r.label}|${r.lat}|${r.lng}`} role="option">
                    <button
                      type="button"
                      onClick={() => pickAddress(r)}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 12px",
                        background: "transparent",
                        border: 0,
                        borderBottom: "1px solid #333",
                        color: "#fff",
                        cursor: "pointer",
                        fontSize: 14,
                      }}
                    >
                      {r.label}
                      {!r.exact && <div style={{ fontSize: 11, opacity: 0.6 }}>street only, no house number</div>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {destination ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 13, color: "#7fd9a4" }}>Destination set</span>
              <button
                onClick={clearDest}
                style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid #666", background: "transparent", color: "#ccc", cursor: "pointer", fontSize: 13 }}
              >
                Clear
              </button>
            </div>
          ) : searchError ? (
            <div style={{ fontSize: 13, color: "#ff8a80" }}>{searchError}</div>
          ) : noMatch ? (
            <div style={{ fontSize: 13, color: "#ffb74d" }}>
              No matching address found. Check the spelling or add the city.
            </div>
          ) : searching ? (
            <div style={{ fontSize: 13, opacity: 0.7 }}>Searching…</div>
          ) : matchedQuery && suggestions.length > 0 ? (
            <div style={{ fontSize: 13, opacity: 0.7 }}>
              No exact match, showing results for &ldquo;{matchedQuery}&rdquo;. Pick one or refine the address.
            </div>
          ) : address.trim().length >= 3 ? (
            <div style={{ fontSize: 13, opacity: 0.7 }}>Pick an address from the list to set the destination.</div>
          ) : null}
        </div>


                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button onClick={() => startTrip(job, false)} disabled={!destination} style={btn("#0a9be6", { opacity: destination ? 1 : 0.5 })}>
                          Start trip
                        </button>
                        {isLocal && (
                          <button onClick={() => startTrip(job, true)} disabled={!destination} style={{ ...ghost, borderStyle: "dashed", opacity: destination ? 1 : 0.5 }}>
                            Simulate location (testing only)
                          </button>
                        )}
                        <button onClick={() => setStartingId(null)} style={ghost}>Cancel</button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
            <button onClick={() => loadTrips()} disabled={loading} style={ghost}>{loading ? "Refreshing…" : "Refresh jobs"}</button>
          </div>
        )}

        {error && <div style={{ color: "#ff8a80", maxWidth: 340, textAlign: "center" }}>{error}</div>}
      </main>
    </>
  );
}
