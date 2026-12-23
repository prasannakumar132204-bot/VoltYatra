import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { depString, depHour } from "./format.js";
import { Arrow, Logo } from "./components/bits.jsx";
import TripForm from "./components/TripForm.jsx";
import { Verdict, RouteOptions, TripSheet, BatteryChart } from "./components/Results.jsx";
import MapView from "./components/MapView.jsx";
import Insights from "./components/Insights.jsx";
import ChargerDrawer from "./components/ChargerDrawer.jsx";
import Ledger from "./components/Ledger.jsx";
import Method from "./components/Method.jsx";
import EdgeTelemetry from "./components/EdgeTelemetry.jsx";
import CommandCentre from "./components/CommandCentre.jsx";
import VehicleHero from "./components/VehicleHero.jsx";
import Account from "./components/Account.jsx";
import Garage from "./components/Garage.jsx";
import { copyText, decodeTrip, shareUrl, tripSheetText } from "./share.js";

const VIEWS = ["garage", "plan", "command", "ledger", "edge", "method", "account"];
const FORM_KEY = "voltyatra.trip.v1";
const META_KEY = "voltyatra.meta.v1";
const LAST_KEY = "voltyatra.lastplan.v1";
const THEME_KEY = "voltyatra.theme";
const THEMES = ["system", "light", "dark"];

const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const isNetworkError = (e) => e && e.name !== "AbortError" && e.status === undefined;

function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem(THEME_KEY) || "dark"; } catch { return "system"; } });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.theme; else root.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }, [theme]);
  const next = () => setTheme((t) => THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]);
  return [theme, next];
}

function useHashView() {
  const read = () => { const v = (window.location.hash || "#garage").slice(1); return VIEWS.includes(v) ? v : "garage"; };
  const [view, setView] = useState(read);
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return view;
}

function tripFromDemo(d) {
  const { label, hour, ...rest } = d;
  return { ...rest, dep: depString(hour) };
}

function haversineKm(a, b) {
  const rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(q));
}

// Estimate a charger's route progress using the closest route vertex. This is a
// planning aid, not turn-by-turn navigation or a live vehicle position.
function liveChargerEstimate(charger, route, trip, vehicle) {
  const point = { lat: Number(charger.latitude), lon: Number(charger.longitude) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon) || !route?.path?.length) return null;
  let progress = 0, bestOffset = Infinity, travelled = 0, bestProgress = 0;
  const path = route.path;
  for (let i = 0; i < path.length; i += 1) {
    const node = { lat: Number(path[i].lat), lon: Number(path[i].lon) };
    const offset = haversineKm(point, node);
    if (offset < bestOffset) { bestOffset = offset; bestProgress = travelled; }
    if (i < path.length - 1) travelled += haversineKm(node, { lat: Number(path[i + 1].lat), lon: Number(path[i + 1].lon) });
  }
  progress = bestProgress + bestOffset;
  const capacity = Number(vehicle?.kwh) || 40;
  const consumption = vehicle?.two ? 4.5 : 16.5; // conservative planning estimate, kWh/100 km
  const usablePct = Math.max(0, Number(trip?.soc || 0) - Number(trip?.minArr || 15));
  const estimatedRange = (capacity * usablePct / 100) / consumption * 100;
  return { routeDistanceKm: progress, offRouteKm: bestOffset, estimatedRangeKm: estimatedRange, reachable: progress <= estimatedRange };
}

function connectorData(charger) {
  const connections = Array.isArray(charger?.connections) ? charger.connections : [];
  return connections.map((connection) => {
    const nested = connection?.connectionType || connection?.ConnectionType || {};
    const rawIds = [connection?.typeId, connection?.connectionTypeId, connection?.ConnectionTypeID, nested?.id, nested?.ID];
    const ids = rawIds.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value >= 0);
    const labels = [connection?.type, connection?.formalName, connection?.title, connection?.name,
      connection?.Title, connection?.FormalName, nested?.title, nested?.Title, nested?.formalName,
      nested?.FormalName, nested?.titleEN, nested?.TitleEN]
      .map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
    return { ids, labels };
  });
}

// Open Charge Map ConnectionType reference IDs, grouped for a usable filter.
// These are connector IDs, not charger-type/current-type IDs.
const CONNECTOR_FILTER_GROUPS = [
  { label: "DC fast charging", options: [
    { id: "ccs2", label: "CCS Type 2", ids: [33], terms: ["ccs (type 2)", "ccs type 2", "configuration ff"] },
    { id: "ccs-unspecified", label: "CCS (variant unspecified)", ids: [], exactTerms: ["ccs"], terms: [] },
    { id: "ccs1", label: "CCS Type 1", ids: [32], terms: ["ccs (type 1)", "ccs type 1", "configuration ee"] },
    { id: "chademo", label: "CHAdeMO", ids: [2], terms: ["chademo", "cha demo", "configuration aa"] },
    { id: "gbt-dc", label: "GB/T DC", ids: [1040], terms: ["gb-t dc", "gb/t dc", "20234.3"] },
  ]},
  { label: "AC vehicle connectors", options: [
    { id: "type2", label: "Type 2 AC", ids: [25, 1036], terms: ["type 2 ac", "type 2 (socket", "type 2 (tethered", "iec 62196-2 type 2", "mennekes"] },
    { id: "type1", label: "Type 1 (J1772)", ids: [1], terms: ["type 1 (j1772)", "sae j1772"] },
    { id: "gbt-ac", label: "GB/T AC", ids: [1038, 1039], terms: ["gb-t ac", "gb/t ac", "20234.2"] },
    { id: "tesla-supercharger", label: "Tesla Supercharger", ids: [27], terms: ["tesla supercharger"] },
    { id: "tesla-vehicle", label: "Tesla vehicle connector", ids: [8, 30], terms: ["tesla (model", "tesla (roadster)"] },
    { id: "tesla-destination", label: "Tesla Destination AC", ids: [], terms: ["tesla destination"] },
    { id: "scame-3c", label: "SCAME Type 3C", ids: [26], terms: ["scame type 3c", "iec 62196-2 type 3"] },
    { id: "scame-3a", label: "SCAME Type 3A", ids: [36], terms: ["scame type 3a"] },
  ]},
  { label: "Domestic and industrial sockets", options: [
    { id: "india-15a", label: "India 15A / LECCS (explicit only)", ids: [], terms: ["15a", "15 amp", "15-amp", "indian 15", "indian domestic socket", "leccs", "bharat ac-001", "bharat ac001", "bharat dc-001", "bharat dc001"] },
    { id: "bs1363", label: "BS1363 3-pin 13A", ids: [3], terms: ["bs1363", "type g"] },
    { id: "cee-3", label: "CEE 3-pin", ids: [16], terms: ["cee 3 pin"] },
    { id: "cee-5", label: "CEE 5-pin", ids: [17], terms: ["cee 5 pin"] },
    { id: "blue-commando", label: "Blue Commando", ids: [4], terms: ["blue commando"] },
    { id: "schuko", label: "Schuko / Type F", ids: [28], terms: ["schuko", "cee 7/4", "type f"] },
    { id: "cee-7-5", label: "CEE 7/5", ids: [23], terms: ["cee 7/5"] },
    { id: "europlug", label: "Europlug 2-pin", ids: [13], terms: ["europlug", "cee 7/16"] },
    { id: "iec60309-3", label: "IEC 60309 3-pin", ids: [34], terms: ["iec 60309 3-pin"] },
    { id: "iec60309-5", label: "IEC 60309 5-pin", ids: [35], terms: ["iec 60309 5-pin"] },
    { id: "nema", label: "NEMA socket family", ids: [9, 10, 11, 14, 15, 22, 1042], terms: ["nema "] },
    { id: "swiss-t13", label: "Swiss Type J / T13", ids: [1037], terms: ["t13", "type j", "sec1011"] },
    { id: "anz-3phase", label: "AS/NZ 3-phase 5-pin", ids: [1041], terms: ["as/nzs 3123", "three phase 5-pin"] },
    { id: "type-i-anz", label: "Type I (AS 3112)", ids: [29], terms: ["type i (as 3112)"] },
  ]},
  { label: "Other / specialist", options: [
    { id: "tesla-swap", label: "Tesla Battery Swap", ids: [31], terms: ["tesla battery swap"] },
    { id: "wireless", label: "Wireless charging", ids: [24], terms: ["wireless charging"] },
    { id: "inductive-large", label: "Large-paddle inductive", ids: [5], terms: ["lp inductive", "large paddle"] },
    { id: "inductive-small", label: "Small-paddle inductive", ids: [6], terms: ["sp inductive", "small paddle"] },
    { id: "avcon", label: "Avcon", ids: [7], terms: ["avcon"] },
    { id: "cee-plus", label: "CEE+ 7-pin", ids: [18], terms: ["cee+ 7 pin"] },
    { id: "xlr", label: "XLR 4-pin", ids: [21], terms: ["xlr plug"] },
    { id: "unknown", label: "Unknown / unspecified", ids: [0], terms: ["unknown", "not specified"] },
  ]},
];
const CONNECTOR_FILTERS = CONNECTOR_FILTER_GROUPS.flatMap((group) => group.options);

function matchesConnector(charger, filter) {
  // All means every station with at least one recorded connector; records with
  // no connector metadata are not shown as compatible charging points.
  if (filter === "all") return Array.isArray(charger?.connections) && charger.connections.some((c) => connectorData({ connections: [c] }).some((x) => x.ids.some((id) => id > 0) || x.labels.some((label) => label && !["unknown", "not specified"].includes(label))));
  const definition = CONNECTOR_FILTERS.find((item) => item.id === filter);
  if (!definition) return false;
  return connectorData(charger).some(({ ids, labels }) =>
    ids.some((id) => definition.ids.includes(id)) ||
    labels.some((label) => (definition.exactTerms || []).includes(label) || definition.terms.some((term) => label.includes(term)))
  );
}

function connectorFilterCounts(chargers) {
  const counts = { all: chargers.length };
  CONNECTOR_FILTERS.forEach(({ id }) => { counts[id] = 0; });
  chargers.forEach((charger) => CONNECTOR_FILTERS.forEach(({ id }) => {
    if (matchesConnector(charger, id)) counts[id] += 1;
  }));
  return counts;
}

export default function App() {
  const view = useHashView();
  const [theme, nextTheme] = useTheme();
  const [offline, setOffline] = useState(null); // { savedAt, trip } when showing a saved plan
  const [meta, setMeta] = useState(null);
  const [metaErr, setMetaErr] = useState(null);
  const [trip, setTrip] = useState(null);
  const [result, setResult] = useState(null);
  const [beforePlan, setBeforePlan] = useState(null);
  const [planErr, setPlanErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const [insights, setInsights] = useState(null);
  const [chargers, setChargers] = useState([]);
  const [liveChargers, setLiveChargers] = useState([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState(null);
  const [liveDistance, setLiveDistance] = useState(25);
  const [liveSearchArea, setLiveSearchArea] = useState("route");
  const [liveFetchedAt, setLiveFetchedAt] = useState(null);
  const [liveSources, setLiveSources] = useState([]);
  const [liveWarnings, setLiveWarnings] = useState([]);
  const [liveTargetCount, setLiveTargetCount] = useState(100);
  const [liveConnectorFilter, setLiveConnectorFilter] = useState("all");
  const [selectedLiveId, setSelectedLiveId] = useState(null);
  const [unavailableLiveIds, setUnavailableLiveIds] = useState([]);
  const [edgeFaultIds, setEdgeFaultIds] = useState([]);
  const [edgeSolarById, setEdgeSolarById] = useState({});
  const [drawer, setDrawer] = useState(null);
  const [toast, setToast] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [planTick, setPlanTick] = useState(0);
  const lastStops = useRef("");
  const pendingMsg = useRef(null);

  // load metadata, then the trip from a shared link, the last session, or the first demo
  useEffect(() => {
    const start = (m) => {
      setMeta(m);
      const valid = (t) => t && m.towns.some((x) => x.code === t.from) && m.towns.some((x) => x.code === t.to)
        && m.vehicles.some((v) => v.id === t.veh) && !isNaN(new Date(t.dep));
      const params = new URLSearchParams(window.location.search);
      const shared = params.get("trip") ? decodeTrip(params.get("trip")) : null;
      if (params.has("trip")) window.history.replaceState(null, "", window.location.pathname + (window.location.hash || "#plan"));
      const saved = load(FORM_KEY);
      setTrip(valid(shared) ? shared : valid(saved) ? saved : tripFromDemo(m.demos[0]));
    };
    api.meta().then((m) => { save(META_KEY, m); start(m); }).catch((e) => {
      const cached = load(META_KEY);
      if (cached && isNetworkError(e)) start(cached); else setMetaErr(e.message);
    });
  }, []);

  useEffect(() => { if (trip) save(FORM_KEY, trip); }, [trip]);

  // plan the trip (debounced, previous request cancelled)
  useEffect(() => {
    if (!trip) return;
    if (trip.from === trip.to) { setResult(null); setPlanErr("Start and destination are the same. Pick two different towns."); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setBusy(true);
      api.plan(trip, ctl.signal).then((res) => {
        setPlanErr(null);
        setOffline(null);
        save(LAST_KEY, { trip, result: res, savedAt: Date.now(), insights: null });
        const keep = res.selected;
        const s = Math.min(keep, res.routes.length - 1);
        setResult(res);
        setSel(s);
        const ids = res.routes[s].plan ? res.routes[s].plan.stops.map((x) => x.charger.id).join() : "";
        if (pendingMsg.current) {
          const changed = lastStops.current && ids !== lastStops.current;
          setToast(pendingMsg.current + (changed ? " Your trip was re-planned." : ""));
          pendingMsg.current = null;
        }
        lastStops.current = ids;
      }).catch((e) => {
        if (e.name === "AbortError") return;
        const last = load(LAST_KEY);
        if (isNetworkError(e) && last && last.result) {
          setOffline({ savedAt: last.savedAt, trip: last.trip });
          setResult(last.result);
          setSel(Math.min(last.result.selected, last.result.routes.length - 1));
          setInsights(last.insights || null);
          setPlanErr(null);
        } else {
          setPlanErr(isNetworkError(e) ? "No connection to the server, and no saved plan yet." : e.message);
        }
      })
        .finally(() => setBusy(false));
    }, 250);
    return () => { clearTimeout(t); ctl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, planTick]);

  // Station-mounted phone fault alerts are treated as unavailable only when
  // the operator uses the Open Charge Map charger ID as station_id.
  useEffect(() => {
    api.edgeTelemetry().then((payload) => {
      const latest = new Map();
      (payload?.observations || []).forEach((row) => {
        if (!latest.has(String(row.station_id))) latest.set(String(row.station_id), row);
      });
      setEdgeFaultIds([...latest.entries()].filter(([, row]) => row.led_state === "red").map(([id]) => id));
      setEdgeSolarById(Object.fromEntries([...latest.entries()].filter(([, row]) => row.solar_share_pct != null).map(([id, row]) => [id, Number(row.solar_share_pct)])));
    }).catch(() => setEdgeFaultIds([]));
  }, [refreshKey, liveFetchedAt]);

  // all chargers with scores at the departure hour (for the map)
  const hour = trip ? depHour(trip.dep) : new Date().getHours();
  useEffect(() => { api.chargers(hour).then(setChargers).catch(() => setChargers([])); }, [hour, refreshKey]);

  // insights for the selected route
  useEffect(() => {
    if (!result || !trip || offline) return;
    const r = result.routes[sel];
    if (!r) return;
    setInsights(null);
    const ctl = new AbortController();
    api.insights(trip, r.path.map((n) => n.code), ctl.signal).then((ins) => {
      setInsights(ins);
      const last = load(LAST_KEY);
      if (last && last.result && last.result.routes[last.result.selected] && sel === last.result.selected) save(LAST_KEY, { ...last, insights: ins });
    }).catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, sel]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5200); return () => clearTimeout(t); }, [toast]);

  const onDemo = (i) => { setSel(0); setTrip(tripFromDemo(meta.demos[i])); };
  const onSelectRoute = useCallback((i) => {
    setSel(i);
    setResult((r) => { if (r && r.routes[i]) lastStops.current = r.routes[i].plan ? r.routes[i].plan.stops.map((x) => x.charger.id).join() : ""; return r; });
  }, []);
  const onCharger = useCallback((id) => setDrawer(id), []);
  const loadLiveChargers = useCallback(async (route, distance) => {
    if (!route?.path?.length) return;
    const cityCentres = {
      chennai: { name: "Chennai", lat: 13.0827, lon: 80.2707 },
      coimbatore: { name: "Coimbatore", lat: 11.0168, lon: 76.9558 },
      trichy: { name: "Tiruchirappalli", lat: 10.7905, lon: 78.7047 },
      vijayawada: {name:"Vijayawada",lat:16.5062,lon:80.648},
      visakhapatnam: {name:"Visakhapatnam",lat:17.6868,lon:83.2185},
      hyderabad: {name:"Hyderabad",lat:17.385,lon:78.4867},
      warangal: {name:"Warangal",lat:17.9689,lon:79.5941},
      madurai: { name: "Madurai", lat: 9.9252, lon: 78.1198 },
    };
    setLiveLoading(true);
    setLiveError(null);
    try {
      let centres = [];
      let searchRadius = distance;
      if (liveSearchArea === "route") {
        // Sample the entire route, not just its midpoint, so both ends and
        // intermediate towns contribute nearby stations.
        const path = route.path;
        const sampleCount = Math.min(7, Math.max(3, Math.ceil(path.length / 18)));
        const indexes = Array.from({ length: sampleCount }, (_, i) => Math.round(i * (path.length - 1) / (sampleCount - 1)));
        centres = [...new Set(indexes)].map((index) => ({ lat: Number(path[index].lat), lon: Number(path[index].lon) }));
        searchRadius = Math.min(distance, 25);
      } else if (liveSearchArea === "tamilnadu") {
        centres = [cityCentres.chennai,cityCentres.coimbatore,cityCentres.trichy,cityCentres.madurai];
        searchRadius = Math.min(distance, 50);
      } else {
        centres = [cityCentres[liveSearchArea] || cityCentres.chennai];
      }
      const responses = [];
      // Keep public directory requests sequential to reduce Overpass rate-limit pressure.
      for (const centre of centres) {
        try { responses.push(await api.liveChargers(centre.lat, centre.lon, searchRadius)); }
        catch (error) { responses.push({ chargers: [], warnings: [error.message || "A directory request failed."] }); }
      }
      const byId = new Map();
      const records = [];
      for (const response of responses) {
        for (const station of (Array.isArray(response?.chargers) ? response.chargers : [])) {
          const key = station.id != null ? String(station.id) : `${Number(station.latitude).toFixed(5)},${Number(station.longitude).toFixed(5)},${String(station.name || "").toLowerCase()}`;
          if (!byId.has(key)) { byId.set(key, station); records.push(station); }
          else {
            const existing = byId.get(key);
            const signatures = new Set((existing.connections || []).map((c) => `${c.typeId ?? ""}|${String(c.type || "").toLowerCase()}`));
            for (const connection of (station.connections || [])) {
              const signature = `${connection.typeId ?? ""}|${String(connection.type || "").toLowerCase()}`;
              if (!signatures.has(signature) && (connection.type || connection.typeId != null)) { existing.connections = [...(existing.connections || []), connection]; signatures.add(signature); }
            }
            existing.sources = [...new Set([...(existing.sources || [existing.source]), ...(station.sources || [station.source])].filter(Boolean))];
          }
        }
      }
      setLiveChargers(records);
      setLiveFetchedAt(Math.max(...responses.map((x) => x?.fetchedAt || Date.now())));
      setLiveSources([...new Set(responses.flatMap((x) => x?.sources || [x?.source]).filter(Boolean))]);
      const warnings = responses.flatMap((x) => x?.warnings || (x?.warning ? [x.warning] : []));
      setLiveWarnings([...new Set(warnings)]);
      setLiveTargetCount(100);
      if (warnings.length) setLiveError(`${warnings.length} directory request(s) had warnings. Available results are still shown.`);
    } catch (error) {
      setLiveError(error.message || "Could not load live charger directory data.");
      setLiveChargers([]);
    } finally {
      setLiveLoading(false);
    }
  }, [liveSearchArea]);
  // Automatically load aggregated directory locations whenever the search changes.
  // This keeps the map connected without requiring the user to press the manual refresh button.
  useEffect(() => {
    if (!result || offline) return;
    const route = result.routes[sel];
    if (!route?.path?.length) return;
    loadLiveChargers(route, liveDistance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, sel, liveDistance, liveSearchArea, offline]);

  const onHour = (h) => setTrip({ ...trip, dep: depString(h, trip.dep) });
  const onReported = (c, status, res) => {
    setDrawer(null);
    setBeforePlan({ trip: JSON.stringify(trip), route: result?.routes?.[sel] });
    const label = { ok: "Worked", slow: "Slow", down: "Not working", occ: "Occupied" }[status];
    pendingMsg.current = `Reported "${label}" for ${c.name}. Score ${res.before} to ${res.after}.`;
    setRefreshKey((k) => k + 1);
    setPlanTick((k) => k + 1);
  };

  const vehicle = meta && trip ? meta.vehicles.find((v) => v.id === trip.veh) : null;
  const viewTrip = offline ? offline.trip : trip;
  const activeRoute = result?.routes?.[sel];
  const liveEvaluated = liveChargers.map((c) => ({ charger: c, estimate: liveChargerEstimate(c, activeRoute, viewTrip, vehicle) }));
  const routeCorridorKm = 20;
  const inSelectedArea = (item) => !["route"].includes(liveSearchArea) || (item.estimate && item.estimate.offRouteKm <= routeCorridorKm);
  const areaLive = liveEvaluated.filter(inSelectedArea);
  const filteredLive = areaLive.filter(({ charger }) => matchesConnector(charger, liveConnectorFilter)
    && !edgeFaultIds.includes(String(charger.id)));
  const connectorCounts = connectorFilterCounts(areaLive.map((x) => x.charger));
  // Recommendations and fallback must use the same filtered charger set as the list/map.
  const greenAwareCost = (x) => x.estimate.routeDistanceKm + x.estimate.offRouteKm - (edgeSolarById[String(x.charger.id)] || 0) * 0.05;
  const recommendedLive = filteredLive.filter((x) => x.estimate?.reachable && !unavailableLiveIds.includes(String(x.charger.id)))
    .sort((a, b) => greenAwareCost(a) - greenAwareCost(b))[0] || null;
  const selectedLive = liveChargers.find((c) => String(c.id) === String(selectedLiveId)) || null;
  const fallbackLive = selectedLive && unavailableLiveIds.includes(String(selectedLive.id))
    ? filteredLive.filter((x) => String(x.charger.id) !== String(selectedLive.id) && !unavailableLiveIds.includes(String(x.charger.id)) && x.estimate?.reachable)
      .sort((a, b) => (a.estimate.routeDistanceKm + a.estimate.offRouteKm) - (b.estimate.routeDistanceKm + b.estimate.offRouteKm))[0] || null
    : null;

  const copySheet = async (route) => {
    const ok = await copyText(tripSheetText(route, viewTrip, meta));
    setToast(ok ? "Trip sheet copied. Paste it into WhatsApp or a message." : "Could not copy. Select the trip sheet and copy it by hand.");
  };
  const copyLink = async () => {
    const ok = await copyText(shareUrl(viewTrip));
    setToast(ok ? "Link copied. Anyone who opens it sees this trip planned." : "Could not copy the link.");
  };
  const savedLabel = offline ? new Date(offline.savedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <>
      <header className="mast">
        <div className="wrap">
          <div className="sign"><div className="sign-in">
            <a className="brand" href="#garage"><Logo /><div><b>VoltYatra</b><small>EV trips around chargers that work</small></div></a>
            <nav className="nav" aria-label="Sections">
              <a href="#garage" aria-current={view === "garage" ? "page" : undefined}>Discover <Arrow /></a>
              <a href="#plan" aria-current={view === "plan" ? "page" : undefined}>Plan a trip <Arrow /></a>
              <a href="#command" aria-current={view === "command" ? "page" : undefined}>Command centre <Arrow /></a>
              <a href="#ledger" aria-current={view === "ledger" ? "page" : undefined}>Charger ledger <Arrow /></a>
              <a href="#edge" aria-current={view === "edge" ? "page" : undefined}>Edge Lab <Arrow /></a>
              <a href="#method" aria-current={view === "method" ? "page" : undefined}>Energy Insights <Arrow /></a>
              <a href="#account" aria-current={view === "account" ? "page" : undefined}>Account</a>
            </nav>
            <span className="pill" title="Charger data and seeded reports are simulated">Tamil Nadu + Andhra demo network</span>
            <button type="button" className="theme-btn" onClick={nextTheme} aria-label={`Colour theme: ${theme}. Change theme`}>
              Theme: {theme === "system" ? "Auto" : theme === "light" ? "Light" : "Dark"}
            </button>
          </div></div>
        </div>
      </header>

      <main className="wrap">
        {metaErr && (
          <div className="panel error-box">
            <h2>Cannot reach the VoltYatra server</h2>
            <p>Start the backend first. In a terminal, open the <code>backend</code> folder and run <code>uvicorn app.main:app --reload --port 8001</code>, then refresh this page.</p>
            <p className="note">Details: {metaErr}</p>
          </div>
        )}

        {view === "account" && <Account />}
        {meta && view === "garage" && <Garage meta={meta} trip={trip} setTrip={setTrip} />}

        {meta && trip && view === "plan" && (
          <>
          <VehicleHero trip={trip} meta={meta} />
          <div className="plan-grid">
            <TripForm meta={meta} trip={trip} setTrip={setTrip} onDemo={onDemo} />
            <div className={`results${busy ? " busy" : ""}`} aria-live="polite">
              {offline && (
                <div className="offline" role="status">
                  <span>No connection. Showing your last saved plan from {savedLabel}. Changes to the trip sheet will apply when you are back online.</span>
                  <button type="button" onClick={() => setPlanTick((k) => k + 1)}>Try again</button>
                </div>
              )}
              {planErr && <div className="panel error-box"><h2>Could not plan this trip</h2><p className="note">{planErr}</p></div>}
              {!result && !planErr && <div className="panel card"><div className="skeleton" /></div>}
              {result && !planErr && (() => {
                const r = result.routes[sel];
                return (
                  <>
                    <Verdict route={r} trip={viewTrip} meta={meta} ms={offline ? null : result.ms} />
                    {beforePlan?.route && beforePlan.trip === JSON.stringify(trip) && <div className="panel card"><div className="card-h"><h2>Before and after charger report</h2><button type="button" onClick={() => setBeforePlan(null)}>Dismiss</button></div><div className="two">{[["Previous", beforePlan.route], ["Updated", r]].map(([label, route]) => <div key={label}><h3>{label}</h3>{route.plan ? <><p>{Math.round(route.km)} km · Arrival {Math.round(route.plan.arrDest)}%</p>{route.plan.stops.map(st => <p key={st.charger.id}>{st.charger.name} · Backup: {st.backup?.charger.name || "None"}</p>)}</> : <p>No feasible plan</p>}</div>)}</div></div>}
                    <RouteOptions routes={result.routes} sel={sel} onSelect={onSelectRoute} />
                    <div className="two">
                      <div className="panel card">
                        <div className="card-h"><h2>Route map</h2>
                          <div className="legend"><span><i style={{ background: "var(--good)" }} />80+</span><span><i style={{ background: "var(--warn)" }} />50 to 79</span><span><i style={{ background: "var(--bad)" }} />below 50</span><span><i style={{ background: "#0878E8" }} />Live directory</span></div>
                        </div>
                        <MapView meta={meta} routes={result.routes} sel={sel} chargers={chargers} liveChargers={filteredLive.map((x) => x.charger)}
                          selectedLiveId={selectedLiveId} unavailableLiveIds={unavailableLiveIds}
                          onSelectLiveCharger={setSelectedLiveId} onSelectRoute={onSelectRoute} onCharger={onCharger} />
                        <div className="live-tools">
                          <div>
                            <strong>Live charging locations</strong>
                            <p className="note">Aggregated public directory locations. Along route samples the full route and keeps stations within 20 km of it. City searches cover Chennai, Coimbatore, Tiruchirappalli and Madurai independently; All four cities combines and deduplicates those results.</p>
                          </div>
                          <div className="live-actions">
                            <label className="note" htmlFor="live-area">Area</label>
                            <select id="live-area" value={liveSearchArea} onChange={(e) => setLiveSearchArea(e.target.value)}>
                              <option value="route">Along route</option>
                              <option value="chennai">Chennai city</option>
                              <option value="coimbatore">Coimbatore city</option>
                              <option value="trichy">Tiruchirappalli city</option>
                              <option value="madurai">Madurai city</option>
                              <option value="vijayawada">Vijayawada</option>
                              <option value="visakhapatnam">Visakhapatnam</option>
                              <option value="hyderabad">Hyderabad</option>
                              <option value="warangal">Warangal</option>
                              <option value="tamilnadu">All four cities · Tamil Nadu</option>
                            </select>
                            <label className="note" htmlFor="live-distance">Radius</label>
                            <select id="live-distance" value={liveDistance} onChange={(e) => setLiveDistance(Number(e.target.value))}>
                              <option value={10}>10 km</option>
                              <option value={25}>25 km</option>
                              <option value={50}>50 km</option>
                              <option value={100}>100 km</option>
                            </select>
                            <button type="button" className="btn-quiet" disabled={liveLoading} onClick={() => loadLiveChargers(r, liveDistance)}>
                              {liveLoading ? "Loading…" : liveChargers.length ? "Refresh live chargers" : "Find live chargers"}
                            </button>
                          </div>
                        </div>
                        {liveError && <p className="alert warn" role="status">{liveError}</p>}
                        {liveChargers.length > 0 && (
                          <div className="live-results" aria-live="polite">
                            <div className="live-summary"><b>{areaLive.length} matching-area locations <span className="note">· {liveChargers.length} fetched · target {liveTargetCount}</span></b><span className="note">Sources: {liveSources.join(" + ") || "charging directories"} · public directory data, not guaranteed live availability</span></div>
                            {liveWarnings.length > 0 && <p className="note" role="status">Some directory sources could not be reached: {liveWarnings.join(" ")}</p>}
                            <div className="live-actions live-filter-row">
                              <label className="note" htmlFor="live-connector">Connector</label>
                              <select id="live-connector" value={liveConnectorFilter} onChange={(e) => setLiveConnectorFilter(e.target.value)}>
                                <option value="all">All connectors ({connectorCounts.all})</option>
                                {CONNECTOR_FILTER_GROUPS.map((group) => <optgroup key={group.label} label={group.label}>
                                  {group.options.map((option) => <option key={option.id} value={option.id}>{option.label} ({connectorCounts[option.id] || 0})</option>)}
                                </optgroup>)}
                              </select>
                            </div>
                            {recommendedLive && <div className="live-recommendation">
                              <b>Safe-reach / green-aware recommendation</b>
                              <strong>{recommendedLive.charger.name}</strong>
                              <span className="note">Estimated {recommendedLive.estimate.routeDistanceKm.toFixed(1)} km from trip start along the route + {recommendedLive.estimate.offRouteKm.toFixed(1)} km off-route. Estimated available range: {recommendedLive.estimate.estimatedRangeKm.toFixed(0)} km.</span>
                              <button type="button" className="btn-quiet" onClick={() => { setSelectedLiveId(recommendedLive.charger.id); document.getElementById("live-charger-" + recommendedLive.charger.id)?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }}>Select recommended charger</button>
                            </div>}
                            {fallbackLive && <div className="live-recommendation fallback">
                              <b>Fallback charger recommendation</b><strong>{fallbackLive.charger.name}</strong>
                              <span className="note">Your selected charger was marked unavailable. This reachable alternative is the closest remaining option in the loaded directory results.</span>
                              <button type="button" className="btn-quiet" onClick={() => setSelectedLiveId(fallbackLive.charger.id)}>Use fallback charger</button>
                            </div>}
                            {filteredLive.slice(0, 12).map(({ charger: c, estimate }) => {
                              const id = String(c.id); const isSelected = id === String(selectedLiveId); const isDown = unavailableLiveIds.includes(id);
                              return <div className={`live-row${isSelected ? " selected" : ""}${isDown ? " unavailable" : ""}`} id={`live-charger-${c.id}`} key={c.id}>
                                <span className="live-dot" aria-hidden="true" />
                                <div className="live-info"><b>{c.name}{isSelected ? " · Selected" : ""}{isDown ? " · Marked unavailable" : ""}</b>
                                  <span className="note">{[c.address, c.town].filter(Boolean).join(", ") || "Address unavailable"} · {c.distanceKm == null ? "Distance unavailable" : `${Number(c.distanceKm).toFixed(1)} km from search centre`}</span>
                                  <span className="note">{c.operator || "Operator not listed"} · {c.status || "Status unknown"} · {(c.connections || []).map((x) => [x.type, x.powerKW ? `${x.powerKW} kW` : ""].filter(Boolean).join(" ")).filter(Boolean).join(", ") || "Connector details unavailable"} · {edgeSolarById[String(c.id)] == null ? "Clean-energy share unknown" : `${edgeSolarById[String(c.id)]}% reported solar share`}</span>
                                  {estimate && <span className="note">{estimate.reachable ? "Within estimated battery reach" : "Beyond estimated battery reach"} · {estimate.routeDistanceKm.toFixed(1)} km route progress + {estimate.offRouteKm.toFixed(1)} km detour</span>}
                                  <div className="live-card-actions"><button type="button" className="btn-quiet" onClick={() => setSelectedLiveId(c.id)}>{isSelected ? "Selected" : "Select charger"}</button>
                                    <button type="button" className="btn-quiet" onClick={() => setUnavailableLiveIds((ids) => isDown ? ids.filter((x) => x !== id) : [...ids, id])}>{isDown ? "Restore availability" : "Mark unavailable"}</button></div>
                                </div>
                              </div>;
                            })}
                            {filteredLive.length === 0 && <p className="note" role="status">No {CONNECTOR_FILTERS.find((item) => item.id === liveConnectorFilter)?.label || "selected connector"} chargers found in the {areaLive.length} locations in the selected area. A zero count means the provider did not explicitly identify that connector in this search radius. Increase the radius or choose All connectors. India 15A / LECCS is matched only when explicitly labelled; generic 3-pin sockets are not assumed to be 15A.</p>}
                            {filteredLive.length > 12 && <p className="note">Showing 12 of {filteredLive.length} matching locations. The map shows all {filteredLive.length} connector-compatible locations in the selected area.</p>}
                            {liveFetchedAt && <p className="note">Fetched {new Date(liveFetchedAt).toLocaleTimeString("en-IN")}.</p>}
                            <p className="note">Battery reach is an estimate using the selected vehicle, battery percentage and a conservative consumption assumption. It is not a guarantee; the app does not know your live vehicle position. Mark unavailable is a local planning simulation, not a provider status update.</p>
                          </div>
                        )}
                        <p className="note" style={{ margin: "6px 0 0" }}>Connector filters include the Open Charge Map connector reference types and an explicit India 15A / LECCS label filter. Stations without explicit connector details are excluded from connector pins and lists, including All connectors. Tap a blue marker to view an Open Charge Map location. Hover over it to see its name. Green, amber and red markers show VoltYatra reliability scores; numbered pins are planned charging stops.</p>
                        {!result.realRoads && <p className="roads-note" style={{ margin: "4px 0 0" }}>Roads are drawn town to town. Run scripts/fetch_roads.py on the server to show real road shapes.</p>}
                      </div>
                      <div className="panel card">
                        {r.plan ? <TripSheet route={r} trip={viewTrip} meta={meta} onCharger={onCharger} onCopySheet={() => copySheet(r)} onCopyLink={copyLink} />
                          : <p className="note">No plan to show for this route.</p>}
                      </div>
                    </div>
                    <div className="panel card chart">
                      <div className="card-h"><h2>Battery along the route</h2><span className="note">Shaded band: likely range of battery level. Grey: elevation.</span></div>
                      <BatteryChart route={r} reserve={meta.reserve} />
                    </div>
                    {r.plan && (!offline || insights) && <Insights data={insights} toName={r.path[r.path.length - 1].name} onHour={onHour} />}
                  </>
                );
              })()}
            </div>
          </div>
          </>
        )}

        {meta && view === "command" && <CommandCentre meta={meta} trip={trip} setTrip={setTrip} />}
        {meta && view === "ledger" && <Ledger refreshKey={refreshKey} onCharger={onCharger} />}
        {meta && view === "edge" && <EdgeTelemetry />}
        {meta && view === "method" && <Method features={meta.features} />}
      </main>

      <footer className="wrap">
        <p>VoltYatra prototype. Vehicle figures are approximate presets. Charger sites, networks and seeded reports are a simulated Tamil Nadu and Andhra Pradesh demo network; real lists can be imported from the Ministry of Power station data, Open Charge Map or OpenStreetMap.</p>
        <p>Map data &copy; OpenStreetMap contributors.</p>
      </footer>

      {drawer && vehicle && (
        <ChargerDrawer id={drawer} hour={view === "plan" ? hour : new Date().getHours()} vehicle={vehicle}
          onClose={() => setDrawer(null)} onReported={onReported} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
