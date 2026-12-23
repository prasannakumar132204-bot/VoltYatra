const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function call(path, opts = {}) {
  let res;
  try {
    res = await fetch(BASE + path, { headers: { "Content-Type": "application/json", ...(sessionStorage.getItem("vy.token") ? {Authorization: `Bearer ${sessionStorage.getItem("vy.token")}`} : {}) }, ...opts });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("No connection to the server. Check your internet and try again.");
  }
  let body = null;
  try { body = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const msg = body && body.detail ? (typeof body.detail === "string" ? body.detail : "The request was not valid.") : `Server error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return body;
}

export function deviceId() {
  try {
    let id = localStorage.getItem("voltyatra.device");
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
      localStorage.setItem("voltyatra.device", id);
    }
    return id;
  } catch {
    return "anon-" + Math.floor(Math.random() * 1e9);
  }
}

export const api = {
  auth: (action, data) => call(`/api/auth/${action}`, {method: "POST", body: JSON.stringify(data)}),
  me: () => call("/api/auth/me"),
  reports: () => call("/api/auth/reports"),
  review: (id, decision) => call(`/api/auth/reports/${id}/review`, {method:"POST",body:JSON.stringify({decision})}),
  meta: () => call("/api/meta"),
  plan: (trip, signal) => call("/api/plan", { method: "POST", body: JSON.stringify(trip), signal }),
  insights: (trip, path, signal) => call("/api/insights", { method: "POST", body: JSON.stringify({ trip, path }), signal }),
  chargers: (hour) => call(`/api/chargers?hour=${hour}`),
  liveChargers: (lat, lon, distance = 25, signal) => call(`/api/live-chargers?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&distance=${encodeURIComponent(distance)}`, { signal }),
  charger: (id, hour) => call(`/api/chargers/${id}?hour=${hour}`),
  ledger: (hour) => call(`/api/ledger?hour=${hour}`),
  edgeTelemetry: () => call("/api/edge/telemetry"),
  submitEdgeTelemetry: (payload) => call("/api/edge/telemetry", { method: "POST", body: JSON.stringify(payload) }),
  report: (chargerId, status, hour, description, photo) =>
    call("/api/reports", { method: "POST", body: JSON.stringify({ chargerId, status, hour, description, photo, deviceId: deviceId() }) }),
};
