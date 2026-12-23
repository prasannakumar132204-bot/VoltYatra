import { clockAt, fmtMin, rupee } from "./format.js";

const KEYS = ["veh", "from", "to", "dep", "soc", "minArr", "pax", "lug", "ac", "style", "health"];

/** Trip settings packed into a short URL-safe string. */
export function encodeTrip(trip) {
  const vals = KEYS.map((k) => (k === "ac" ? (trip.ac ? 1 : 0) : trip[k]));
  return btoa(unescape(encodeURIComponent(JSON.stringify(vals)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeTrip(str) {
  try {
    const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
    const vals = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!Array.isArray(vals) || vals.length !== KEYS.length) return null;
    const t = Object.fromEntries(KEYS.map((k, i) => [k, vals[i]]));
    t.ac = !!t.ac;
    ["soc", "minArr", "pax", "lug", "health"].forEach((k) => { t[k] = Number(t[k]); });
    return t;
  } catch {
    return null;
  }
}

export function shareUrl(trip) {
  return `${window.location.origin}${window.location.pathname}?trip=${encodeTrip(trip)}#plan`;
}

/** Plain-text trip sheet that reads well when pasted into WhatsApp or SMS. */
export function tripSheetText(route, trip, meta) {
  const p = route.plan;
  const veh = meta.vehicles.find((v) => v.id === trip.veh);
  const from = route.path[0].name, to = route.path[route.path.length - 1].name;
  const lines = [
    `VoltYatra trip: ${from} to ${to}`,
    `${veh.n}, ${Math.round(route.km)} km ${route.name}`,
    "",
    `${clockAt(trip.dep, 0)}  Leave ${from} with ${trip.soc}%`,
  ];
  p.stops.forEach((s, i) => {
    lines.push(`${clockAt(trip.dep, s.arriveMin)}  Stop ${i + 1}: ${s.charger.name} (km ${Math.round(s.pos)}, score ${s.charger.score.score})`);
    lines.push(`       Charge ${Math.round(s.arr)}% to ${s.dep}%, about ${fmtMin(s.stopMin)}, ${rupee(s.cost)}`);
    lines.push(s.backup ? `       Backup: ${s.backup.charger.name}, ${Math.round(s.backup.dist)} km ${s.backup.ahead ? "ahead" : "back"}` : "       No backup in range");
  });
  lines.push(`${clockAt(trip.dep, p.destMin)}  Arrive ${to} with ${Math.round(p.arrDest)}%`);
  lines.push("");
  lines.push(`Total ${fmtMin(p.totalMin)}, charging ${rupee(p.cost)}, trip confidence ${Math.round(p.conf * 100)}%.`);
  lines.push(`Open the plan: ${shareUrl(trip)}`);
  return lines.join("\n");
}

/** Copy text; falls back to a hidden textarea where the Clipboard API is blocked. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
}
