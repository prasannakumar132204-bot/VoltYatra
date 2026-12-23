import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { getVehicleMedia } from "./vehicleMedia.js";
import { fallbackMedia } from "./mediaFallback.js";

const CITIES = [
  { id: "chennai", name: "Chennai", lat: 13.0827, lon: 80.2707 },
  { id: "coimbatore", name: "Coimbatore", lat: 11.0168, lon: 76.9558 },
  { id: "trichy", name: "Tiruchirappalli", lat: 10.7905, lon: 78.7047 },
  { id: "madurai", name: "Madurai", lat: 9.9252, lon: 78.1198 },
];
const connectorText = c => (c.connections||[]).map(x=>x.type||x.formalName||"Unknown connector").filter(Boolean).join(", ") || "Connector not reported";
function trust(c) {
  // Keep provider status updates distinct from actual survey/check dates.
  const isFieldCheck = Boolean(c?.lastVerified);
  const rawDate = c?.lastVerified || c?.lastStatusUpdate;
  const date = rawDate ? new Date(rawDate) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return { label: "No freshness date supplied", basis: "No provider timestamp", score: "Low" };
  }
  const ageDays = Math.max(0, (Date.now() - date.getTime()) / 86400000);
  const basis = isFieldCheck ? "Provider survey / check" : "Provider status update";
  const score = ageDays <= 180 ? "Higher" : ageDays <= 730 ? "Medium" : "Low";
  const label = ageDays <= 180 ? "Recent source date" : ageDays <= 730 ? "Source date is ageing" : "Old source date";
  return { label, basis, score, ageDays };
}
const VEHICLE_PERFORMANCE = {
  nexon45: { range: 350, eff: 14.5, kind: "suv", color: "#7dd3fc" },
  nexon35: { range: 280, eff: 14.2, kind: "suv", color: "#93c5fd" },
  punch35: { range: 270, eff: 13.2, kind: "suv", color: "#fbbf24" },
  tiago24: { range: 190, eff: 12.8, kind: "hatch", color: "#86efac" },
  xuv400: { range: 280, eff: 15.2, kind: "suv", color: "#c4b5fd" },
  zsev: { range: 320, eff: 16.1, kind: "suv", color: "#fda4af" },
  ather450: { range: 105, eff: 2.5, kind: "scooter", color: "#67e8f9" },
};

export default function CommandCentre({ meta, trip, setTrip }){
 const [city,setCity]=useState("tamilnadu"),[radius,setRadius]=useState(30),[stations,setStations]=useState([]),[warnings,setWarnings]=useState([]),[sources,setSources]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(""),[connector,setConnector]=useState("all"),[query,setQuery]=useState(""),[soc,setSoc]=useState(35),[reserve,setReserve]=useState(15),[range,setRange]=useState(350),[price,setPrice]=useState(9),[consumption,setConsumption]=useState(15);
 // Required state for the vehicle visualizer and interactive scenario simulator.
 const [vehicle,setVehicle]=useState(trip?.veh || "nexon45");
 useEffect(() => {
  const id = trip?.veh || "nexon45";
  if (id !== vehicle) setVehicle(id);
  const performance = VEHICLE_PERFORMANCE[id];
  if (performance) { setRange(performance.range); setConsumption(performance.eff); }
 }, [trip?.veh]);
 const [activeFeature,setActiveFeature]=useState(null);
 const [stationVideoOpen,setStationVideoOpen]=useState(false);
 const [scenario,setScenario]=useState("normal");
 const [simBattery,setSimBattery]=useState(80);
 const [loadKg,setLoadKg]=useState(80);
 const [acOn,setAcOn]=useState(true);
 useEffect(() => {
  if (!stationVideoOpen) return undefined;
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  const onKeyDown = (event) => { if (event.key === "Escape") setStationVideoOpen(false); };
  window.addEventListener("keydown", onKeyDown);
  return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
 }, [stationVideoOpen]);
 const search = async () => {
  setLoading(true);
  setError("");
  setWarnings([]);
  try {
    const targets = city === "tamilnadu" ? CITIES : CITIES.filter((item) => item.id === city);
    const results = new Array(targets.length);
    let nextIndex = 0;

    // Overpass is a shared public service. Limit concurrent city searches so
    // one dashboard refresh does not burst four OCM + four Overpass requests.
    const worker = async () => {
      while (true) {
        const index = nextIndex++;
        if (index >= targets.length) return;
        const target = targets[index];
        try {
          results[index] = { ok: true, body: await api.liveChargers(target.lat, target.lon, radius) };
        } catch (reason) {
          results[index] = { ok: false, reason };
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(2, targets.length) }, () => worker()));

    const merged = new Map();
    const warningsFound = [];
    const sourceNames = new Set();
    results.forEach((result, index) => {
      const target = targets[index];
      if (!result?.ok) {
        warningsFound.push(`${target.name}: ${result?.reason?.message || "source unavailable"}`);
        return;
      }
      const body = result.body || {};
      (body.sources || [body.source || "Directory"]).forEach((source) => sourceNames.add(source));
      (body.warnings || []).forEach((warning) => warningsFound.push(warning));
      (body.chargers || []).forEach((station) => {
        const lat = Number(station.latitude);
        const lon = Number(station.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const key = station.id != null
          ? `id:${station.id}`
          : `geo:${lat.toFixed(4)},${lon.toFixed(4)}`;
        const existing = merged.get(key);
        if (!existing) {
          merged.set(key, {
            ...station,
            sources: station.sources || [station.source || body.source || "Directory"],
            cities: [target.name],
          });
          return;
        }
        existing.sources = [...new Set([...(existing.sources || []), station.source || body.source || "Directory"] )];
        existing.cities = [...new Set([...(existing.cities || []), target.name])];
        const signatures = new Set((existing.connections || []).map((connection) =>
          `${connection.typeId ?? connection.type ?? "unknown"}|${connection.powerKW ?? ""}`));
        (station.connections || []).forEach((connection) => {
          const signature = `${connection.typeId ?? connection.type ?? "unknown"}|${connection.powerKW ?? ""}`;
          if (!signatures.has(signature) && (connection.type || connection.typeId != null)) {
            existing.connections = [...(existing.connections || []), connection];
            signatures.add(signature);
          }
        });
      });
    });

    setStations([...merged.values()].sort((a, b) => (a.name || "").localeCompare(b.name || "")));
    setWarnings([...new Set(warningsFound)]);
    setSources([...sourceNames]);
    if (!merged.size) setError("No station records were returned. Try another city or radius.");
    else if (warningsFound.length) setError("Some directory sources were unavailable; showing the records that did load.");
  } catch (err) {
    setError(err.message || "Directory search failed");
  } finally {
    setLoading(false);
  }
 };

 const filtered=useMemo(()=>stations.filter(s=>{const text=`${s.name} ${s.address} ${s.town} ${connectorText(s)}`.toLowerCase();const qok=!query||text.includes(query.toLowerCase());const types=(s.connections||[]).map(x=>`${x.type||""} ${x.formalName||""} ${x.typeId||""}`.toLowerCase());let cok=connector==="all"?true:connector==="ccs2"?types.some(t=>t.includes("ccs")&&t.includes("type 2")||t.includes("33")):connector==="type2"?types.some(t=>(t.includes("type 2")||t.includes("1036")||t.includes("25"))&&!t.includes("ccs")):connector==="chademo"?types.some(t=>t.includes("chademo")||t.includes(" 2 ")):connector==="gbt"?types.some(t=>t.includes("gb/t")||t.includes("gb-t")):connector==="15a"?types.some(t=>/15a|15 amp|leccs/i.test(t)):connector==="cee"?types.some(t=>t.includes("cee")):true;return qok&&cok;}),[stations,query,connector]);

 const VEHICLE_PRESETS = (meta?.vehicles || []).map((item) => {
  const performance = VEHICLE_PERFORMANCE[item.id] || { range: 250, eff: 16, kind: item.two ? "scooter" : "suv", color: "#9ca3af" };
  return {
    id: item.id,
    name: item.n,
    kind: performance.kind,
    battery: item.kwh,
    range: performance.range,
    eff: performance.eff,
    connectors: item.conn || [],
    two: Boolean(item.two),
    dc: item.dc,
    ac: item.ac,
    color: performance.color,
  };
 });
 const changeVehicle = (id) => {
  setVehicle(id);
  const next = VEHICLE_PRESETS.find((item) => item.id === id);
  if (next) { setRange(next.range); setConsumption(next.eff); }
  if (setTrip) setTrip((current) => current ? { ...current, veh: id } : current);
 };

 const selectedVehicle=VEHICLE_PRESETS.find(v=>v.id===vehicle)||VEHICLE_PRESETS[0]||{id:"unknown",name:"Vehicle profile unavailable",kind:"suv",battery:0,range:250,eff:16,connectors:[],color:"#9ca3af"};
 const scenarioFactor={eco:0.88,normal:1,traffic:1.18,hills:1.28,hot:1.14}[scenario]||1;
 const climateFactor=selectedVehicle.two?1:(acOn?1.08:1);
 const simulatedLoad=selectedVehicle.eff*scenarioFactor*climateFactor*(1+loadKg/1200);
 const simulatedRange=Math.round(selectedVehicle.range*(simBattery/100)/scenarioFactor/climateFactor/(1+loadKg/1200));
 const simulationRisk=simulatedRange<80?"High":simulatedRange<150?"Moderate":"Lower";
 const rangeKm=range*Math.max(0,soc-reserve)/100;const safeStations=filtered.filter(s=>{const d=Number(s.distanceKm);return Number.isFinite(d)?d<=rangeKm: true;});const estimatedCost=(range/100*consumption)*(100/100)*price;
 const featureTitles={
  trust:"Station trust & freshness",
  green:"EV cost & green-energy intelligence",
  edge:"Edge AI station monitoring",
  dashboard:"Live mobility dashboard"
 };
 if(activeFeature){
  const back=()=>setActiveFeature(null);
  const stationCards=(rows)=>rows.map((s,i)=>{const t=trust(s);return <article className="command-station" key={`${s.id||s.name}-${i}`}><div className="station-index">{String(i+1).padStart(2,"0")}</div><div className="station-main"><b>{s.name||"Unnamed station"}</b><span>{[s.address,s.town].filter(Boolean).join(" · ")}</span><span className="station-connectors">{(s.connections||[]).map((x,j)=><i key={j}>{x.type||"Unknown connector"}{x.powerKW?` · ${x.powerKW} kW`:""}</i>)}</span><small>{(s.sources||[s.source||"Directory"]).join(" + ")} · {t.label} · {t.basis}</small></div><span className={`trust-tag trust-${t.score.toLowerCase()}`}>{t.score} freshness</span></article>});
  return <div className="command-page feature-page">
   <div className="feature-page-head"><button className="btn-quiet" onClick={back}>← Back to Command Centre</button><span className="command-kicker">VOLT YATRA / FEATURE WORKSPACE</span><h1>{featureTitles[activeFeature]}</h1><p>Dedicated interactive workspace connected to the station directory and vehicle scenario controls.</p></div>
   <div className="feature-page-tabs">{Object.entries(featureTitles).map(([id,title])=><button key={id} className={activeFeature===id?"active":""} onClick={()=>setActiveFeature(id)}>{title}</button>)}</div>
   {activeFeature==="trust"&&<section className="panel command-panel"><div className="vx-trust-workspace-hero"><img src="/station-trust-3d.png" alt="Illustrative 3D EV charging hub concept" onError={fallbackMedia}/><div><span className="command-kicker">STATION TRUST / EVIDENCE FIRST</span><h2>Trust the evidence, not just the pin.</h2><p>Compare source provenance, provider status updates or explicit field-check dates, connector details and community observations. A directory timestamp is not proof that a charger is currently working.</p></div></div><div className="vx-station-evidence-photo"><img src="https://drivetech.partners/storage/3799/req-aC4x7NqIL6kgX6I4jBln3.jpeg" alt="Example of an electric vehicle connected at a public charging site" onError={fallbackMedia}/><span>Charging-hub photo example · DriveTech Partners · not linked to a specific directory station</span></div><div className="vx-station-video-card"><div><span className="command-kicker">FIELD WALKTHROUGH / TAMIL NADU</span><b>See how a public EV charging session works</b><small>RM Views · Tamil Nadu charging-station walkthrough</small></div><button className="btn-primary" onClick={()=>setStationVideoOpen(true)}>▶ Watch station walkthrough</button></div><p className="note">Freshness tier uses the date semantics actually supplied by the source: OSM survey/check dates or OCM status-update dates. It does not certify live operational availability.</p><div className="trust-legend"><span>● Higher: source date within 180 days</span><span>● Medium: 181–730 days</span><span>● Low: older or undated</span></div><div className="command-controls"><label>City<select value={city} onChange={e=>setCity(e.target.value)}><option value="tamilnadu">All four cities</option>{CITIES.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button className="btn-primary" disabled={loading} onClick={search}>{loading?"Searching…":"Refresh source dates"}</button></div><div className="command-station-list">{stationCards([...stations].sort((a,b)=>({Higher:0,Medium:1,Low:2}[trust(a).score]-({Higher:0,Medium:1,Low:2}[trust(b).score]))))}</div></section>}
   {activeFeature==="green"&&<section className="panel command-panel"><h2>Energy, charging cost and carbon assumptions</h2><div className="command-input"><label>Trip distance <b>{range} km</b><input type="range" min="20" max="800" step="10" value={range} onChange={e=>setRange(+e.target.value)}/></label><label>Energy use <b>{consumption} kWh/100 km</b><input type="range" min="8" max="30" value={consumption} onChange={e=>setConsumption(+e.target.value)}/></label><label>Electricity tariff <b>₹{price}/kWh</b><input type="range" min="4" max="25" value={price} onChange={e=>setPrice(+e.target.value)}/></label></div><div className="ai-output"><div><small>ENERGY REQUIRED</small><b>{(range*consumption/100).toFixed(1)} kWh</b></div><div><small>ESTIMATED CHARGING COST</small><b>₹{Math.round(estimatedCost).toLocaleString("en-IN")}</b></div><div><small>ENERGY USE</small><b>{consumption} kWh/100 km</b></div></div><p className="note">Carbon intensity and renewable share are not fabricated. Add a verified grid-emissions or station solar feed before displaying a CO₂ saving figure.</p></section>}
   {activeFeature==="edge"&&<section className="panel command-panel"><h2>Phone-based station monitoring</h2><p>Open the Edge Telemetry workspace to use the phone camera, simulated charger LED panel and operator-confirmed fault observations.</p><button className="btn-primary" onClick={()=>{window.location.hash="edge";}}>Open Edge AI monitoring workspace →</button></section>}
   {activeFeature==="dashboard"&&<section className="panel command-panel"><div className="vx-dashboard-visual"><img src="/station-trust-3d.png" alt="3D illustrative EV charging hub across the Tamil Nadu network" onError={fallbackMedia}/><div><span className="command-kicker">LIVE MOBILITY / TAMIL NADU</span><h2>Tamil Nadu EV network dashboard</h2><p>Refresh real provider directory data for Chennai, Coimbatore, Tiruchirappalli and Madurai.</p></div></div><div className="command-controls"><label>Network area<select value={city} onChange={e=>setCity(e.target.value)}><option value="tamilnadu">All four metropolitan areas</option>{CITIES.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Search radius<select value={radius} onChange={e=>setRadius(+e.target.value)}><option value="10">10 km</option><option value="25">25 km</option><option value="30">30 km</option><option value="50">50 km</option><option value="100">100 km</option></select></label><button className="btn-primary" disabled={loading} onClick={search}>{loading?"Loading network…":"Refresh live network"}</button></div><div className="command-controls"><label>Connector family<select value={connector} onChange={e=>setConnector(e.target.value)}><option value="all">All recorded connectors</option><option value="ccs2">CCS Type 2</option><option value="type2">Type 2 AC</option><option value="chademo">CHAdeMO</option><option value="gbt">GB/T AC or DC</option><option value="15a">India 15A / LECCS (explicit)</option><option value="cee">CEE family</option></select></label><label>Search stations<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Station, city or connector"/></label></div><div className="command-stat-grid"><div className="command-stat"><small>UNIQUE STATIONS</small><b>{stations.length}</b></div><div className="command-stat"><small>CONNECTOR MATCHES</small><b>{filtered.length}</b></div><div className="command-stat"><small>DIRECTORY SOURCES</small><b>{sources.length}</b></div><div className="command-stat"><small>VEHICLE ESTIMATED RANGE</small><b>{simulatedRange} km</b></div></div><div className="vehicle-dashboard-strip"><img src={getVehicleMedia(selectedVehicle.id,selectedVehicle.name).exterior} alt={`${selectedVehicle.name} exterior`} onError={fallbackMedia} /><div><b>{selectedVehicle.name}</b><span>{selectedVehicle.battery} kWh battery · {selectedVehicle.range} km preset range</span><label>Vehicle profile<select value={vehicle} onChange={e=>changeVehicle(e.target.value)}>{VEHICLE_PRESETS.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label></div></div><div className="command-controls"><label>Driving scenario<select value={scenario} onChange={e=>setScenario(e.target.value)}><option value="eco">Eco</option><option value="normal">Normal</option><option value="traffic">Heavy traffic</option><option value="hills">Hilly route</option><option value="hot">Hot weather</option></select></label><label>Battery <b>{simBattery}%</b><input type="range" min="5" max="100" value={simBattery} onChange={e=>setSimBattery(+e.target.value)}/></label></div><div className="command-station-list">{stationCards(filtered.slice(0,40))}{!stations.length&&<p className="note">Click Refresh live network to load provider directory records.</p>}{stations.length>0&&!filtered.length&&<p className="note">No stations match this connector family in the loaded records.</p>}</div></section>}
   {stationVideoOpen&&<div className="vx-video-modal" role="dialog" aria-modal="true" aria-label="Tamil Nadu EV charging-station walkthrough"><div className="vx-video-dialog"><div className="vx-video-top"><div><span className="vx-kicker">STATION TRUST / REAL-WORLD WALKTHROUGH</span><b>How to use a fast-charging station in Tamil Nadu</b></div><button onClick={()=>setStationVideoOpen(false)} aria-label="Close station walkthrough">✕</button></div><div className="vx-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/WArTqLU1JJQ?rel=0" title="Tamil Nadu public EV charging station walkthrough" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/></div><p>Embedded from RM Views on YouTube. The video demonstrates a real-world public charging workflow; it is not evidence of the current status of an individual charger record.</p></div></div>}
   <div className="feature-page-footer"><button className="btn-quiet" onClick={back}>← Return to four command modules</button></div>
  </div>;
 }
 return <div className="command-page vx-command-home">
  <section className="vx-command-hero" style={{backgroundImage:"linear-gradient(90deg,rgba(3,9,7,.96),rgba(3,9,7,.70) 48%,rgba(3,9,7,.18)),url('/station-trust-3d.png')"}}>
   <div><span className="vx-kicker">VOLT YATRA / OPERATIONS SUITE</span><h1>Control the journey.<br/><em>Trust every decision.</em></h1><p>Four connected workspaces for station confidence, sustainable energy, edge observation and city-wide EV operations.</p><div className="vx-command-badges"><span>CHENNAI</span><span>COIMBATORE</span><span>TRICHY</span><span>MADURAI</span></div></div>
   <div className="vx-command-hero-stat"><small>DIRECTORY RECORDS IN SESSION</small><b>{stations.length}</b><span>{sources.length ? sources.join(" + ") : "Search to load source-backed data"}</span></div>
  </section>
  <div className="vx-command-section-title"><div><span className="vx-kicker">YOUR OPERATIONS MODULES</span><h2>Choose a workspace</h2></div><span>04 CORE SYSTEMS</span></div>
  <section className="vx-command-rail">
   <button className="vx-module-card trust-module" onClick={()=>setActiveFeature("trust")}><img src="/station-trust-3d.png" alt="3D EV charging hub scene" onError={fallbackMedia}/><span className="vx-module-shade"/><div><small>01 / STATION INTELLIGENCE</small><b>Trust & freshness</b><span>Verification history · Evidence · Confidence</span><i>Open workspace ↗</i></div></button>
   <button className="vx-module-card green-module" onClick={()=>setActiveFeature("green")}><img src="/station-trust-3d.png" alt="Solar-powered EV hub concept" onError={fallbackMedia}/><span className="vx-module-shade"/><div><small>02 / ENERGY INTELLIGENCE</small><b>Cost & green energy</b><span>Tariffs · Consumption · Carbon assumptions</span><i>Open workspace ↗</i></div></button>
   <button className="vx-module-card edge-module" onClick={()=>setActiveFeature("edge")}><img src="/station-trust-3d.png" alt="EV charging hub monitoring visual" onError={fallbackMedia}/><span className="vx-module-shade"/><div><small>03 / EDGE OBSERVATION</small><b>Edge AI station lab</b><span>Phone camera · LED bench · Fault observations</span><i>Open workspace ↗</i></div></button>
   <button className="vx-module-card live-module" onClick={()=>setActiveFeature("dashboard")}><img src="/station-trust-3d.png" alt="Tamil Nadu EV mobility network concept visual" onError={fallbackMedia}/><span className="vx-module-shade"/><div><small>04 / LIVE OPERATIONS</small><b>Mobility dashboard</b><span>Four cities · Charger discovery · Network overview</span><i>Open workspace ↗</i></div></button>
  </section>
  <div className="vx-command-footnote">Trip planning, vehicle selection and charging-stop decisions stay in the separate <a href="#plan">Plan a Trip</a> experience. This Command Centre is reserved for these four operations modules.</div>
 </div>;
}
