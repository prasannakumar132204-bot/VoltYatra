export const fmtMin = (m) => {
  m = Math.round(m);
  const h = Math.floor(m / 60), mm = m % 60;
  return h ? `${h} h ${String(mm).padStart(2, "0")} min` : `${mm} min`;
};
export const rupee = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
export const pad = (n) => String(n).padStart(2, "0");
export const clockAt = (dep, min) => {
  const d = new Date(dep);
  d.setMinutes(d.getMinutes() + Math.round(min));
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const depHour = (dep) => new Date(dep).getHours();
export function depString(hour, base) {
  const d = base ? new Date(base) : new Date();
  if (!base && d.getHours() >= hour) d.setDate(d.getDate() + 1);
  d.setHours(hour, 0, 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}
export function ago(ms) {
  if (!ms) return "no recent confirmation";
  const h = (Date.now() - ms) / 36e5;
  if (h < 1) return "confirmed working under an hour ago";
  if (h < 48) return `confirmed working ${Math.round(h)} h ago`;
  return `confirmed working ${Math.round(h / 24)} days ago`;
}
export function agoShort(ms) {
  if (!ms) return "none";
  const h = (Date.now() - ms) / 36e5;
  return h < 48 ? `${Math.max(0, Math.round(h))} h ago` : `${Math.round(h / 24)} days ago`;
}
