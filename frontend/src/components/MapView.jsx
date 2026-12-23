import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { stoneHTML } from "./bits.jsx";

const BAND = { good: "#2C7A3F", warn: "#B07A06", bad: "#B23B22" };

/**
 * Leaflet map with OpenStreetMap tiles.
 * Roads follow the real road shape when the server has roads_cache.json
 * (scripts/fetch_roads.py); otherwise they are drawn town to town.
 */
export default function MapView({ meta, routes, sel, chargers, liveChargers = [], selectedLiveId = null, unavailableLiveIds = [], onSelectRoute, onCharger, onSelectLiveCharger }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);

  useEffect(() => {
    map.current = L.map(box.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 13, minZoom: 5,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    map.current.setView([11.2, 78.6], 7);
    return () => { map.current.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    // all roads, faint
    const town = Object.fromEntries(meta.towns.map((t) => [t.code, t]));
    meta.edges.forEach((e) => {
      const pts = e.line && e.line.length > 1 ? e.line : [[town[e.a].lat, town[e.a].lon], [town[e.b].lat, town[e.b].lon]];
      L.polyline(pts, { color: "#8A968F", weight: 2, opacity: 0.45, interactive: false }).addTo(g);
    });
    const shape = (x) => (x.line && x.line.length > 1 ? x.line : x.path.map((n) => [n.lat, n.lon]));
    if (!routes || !routes.length) return;
    const r = routes[sel];
    routes.forEach((x, i) => {
      if (i === sel) return;
      L.polyline(shape(x), { color: "#4D5A53", weight: 3, dashArray: "6 6", opacity: 0.9 })
        .bindTooltip(x.name, { sticky: true }).on("click", () => onSelectRoute(i)).addTo(g);
    });
    const line = L.polyline(shape(r), { color: "#0D5A44", weight: 6, opacity: 0.95, lineJoin: "round" }).addTo(g);

    const p = r.plan;
    const onRoute = new Set(p ? p.chargersOnRoute : []);
    const stopIds = p ? p.stops.map((s) => s.charger.id) : [];
    const backupIds = p ? p.stops.filter((s) => s.backup).map((s) => s.backup.charger.id) : [];
    (chargers || []).forEach((c) => {
      if (stopIds.includes(c.id)) return;
      const on = onRoute.has(c.id);
      const mk = L.circleMarker([c.lat, c.lon], {
        radius: on ? 6 : 3.5, color: "#F8FAF6", weight: on ? 1.5 : 1,
        fillColor: on ? BAND[c.score.band] : "#7A867F", fillOpacity: on ? 1 : 0.55,
      }).bindTooltip(`${c.name}: score ${c.score.score}`).on("click", () => onCharger(c.id)).addTo(g);
      if (backupIds.includes(c.id)) {
        L.circleMarker([c.lat, c.lon], { radius: 11, color: "#16201B", weight: 1.5, dashArray: "3 2", fill: false, interactive: false }).addTo(g);
      }
      return mk;
    });
    // Open Charge Map directory locations use a separate, prominent blue marker.
    // Keep valid coordinates so the map can frame both the route and the live directory pins.
    // Popup content is assigned as text (not HTML) because provider data is external.
    const liveBounds = line.getBounds();
    let liveMarkerCount = 0;
    (liveChargers || []).forEach((c) => {
      const lat = Number(c.latitude);
      const lon = Number(c.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
      liveBounds.extend([lat, lon]);
      liveMarkerCount += 1;
      const isSelected = String(c.id) === String(selectedLiveId);
      const isUnavailable = unavailableLiveIds.includes(String(c.id));
      const marker = L.circleMarker([lat, lon], {
        radius: isSelected ? 11 : 8, color: "#FFFFFF", weight: 2.5,
        fillColor: isUnavailable ? "#B23B22" : isSelected ? "#7A35C8" : "#0878E8", fillOpacity: 1,
        bubblingMouseEvents: false,
      });
      const popup = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = c.name || "Unnamed charging location";
      popup.appendChild(title);
      const details = document.createElement("div");
      details.textContent = [
        c.address || c.town || "Address unavailable",
        c.operator || "Operator not listed",
        c.status || "Status unknown",
        c.distanceKm == null ? "" : `${Number(c.distanceKm).toFixed(1)} km from search point`,
        ...(c.connections || []).map((x) => [x.type, x.powerKW ? `${x.powerKW} kW` : ""].filter(Boolean).join(" · ")),
      ].filter(Boolean).join(" | ");
      popup.appendChild(details);
      const caveat = document.createElement("small");
      caveat.textContent = `Directory listing (${(c.sources || [c.source || "unknown source"]).join(", ")}). Connector details are directory-reported; this does not confirm real-time availability.`;
      popup.appendChild(caveat);
      marker.bindPopup(popup).bindTooltip(c.name || "Live directory charger", { direction: "top", offset: [0, -7] })
        .on("click", () => onSelectLiveCharger && onSelectLiveCharger(c.id)).addTo(g);
    });
    r.path.forEach((n, i) => {
      const end = i === 0 || i === r.path.length - 1;
      L.circleMarker([n.lat, n.lon], { radius: end ? 6 : 3.5, color: "#16201B", weight: 1.5, fillColor: "#F8FAF6", fillOpacity: 1, interactive: false }).addTo(g);
      if (end) L.tooltip({ permanent: true, direction: "right", offset: [8, 0], className: "town-label" }).setLatLng([n.lat, n.lon]).setContent(n.name).addTo(g);
    });
    if (p) p.stops.forEach((s, i) => {
      L.marker([s.charger.lat, s.charger.lon], {
        icon: L.divIcon({ className: "stone-icon", html: stoneHTML(i + 1), iconSize: [22, 28], iconAnchor: [11, 28] }),
        title: `Stop ${i + 1}: ${s.charger.name}`, zIndexOffset: 1000,
      }).on("click", () => onCharger(s.charger.id)).addTo(g);
    });
    // Include the directory pins in the viewport; otherwise valid chargers can be
    // loaded successfully but remain just outside the visible route-only map area.
    m.fitBounds(liveMarkerCount ? liveBounds : line.getBounds(), { padding: [30, 30], maxZoom: 9 });
  }, [meta, routes, sel, chargers, liveChargers, selectedLiveId, unavailableLiveIds, onSelectRoute, onCharger, onSelectLiveCharger]);

  return <div className="map" ref={box} role="region" aria-label="Map of the selected route" />;
}
