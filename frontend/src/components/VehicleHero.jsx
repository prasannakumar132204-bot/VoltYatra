import React, { useEffect, useMemo, useState } from "react";
import { fallbackMedia } from "./mediaFallback.js";
import { getVehicleMedia } from "./vehicleMedia.js";

const maintenance = [
  { id:"battery", name:"Battery & BMS", detail:"Inspect state of charge, battery temperature, pack health and BMS fault history. Live readings require a supported OBD/CAN interface." },
  { id:"motor", name:"Motor & inverter", detail:"Review motor and inverter temperature, warning codes and drive-system status. This demo panel does not read vehicle ECUs." },
  { id:"thermal", name:"Thermal system", detail:"Review cooling-loop condition, coolant level and thermal warnings. Actual values must come from vehicle diagnostics." },
  { id:"brakes", name:"Brakes & tyres", detail:"Maintenance checklist for tyre pressure, tread depth, brake wear and brake-fluid inspection." },
  { id:"charging", name:"Charging system", detail:"Inspect inlet condition, cable/plug compatibility, onboard charger status and recent charging sessions." },
];

function SpeedGauge({ speed }) {
  const angle = -135 + (Math.max(0, Math.min(180, speed)) / 180) * 270;
  return <div className="vx-gauge" aria-label={`Simulated speed ${speed} kilometres per hour`}>
    <div className="vx-gauge-face" style={{"--gauge-fill":`${Math.max(0,Math.min(180,speed))/180*75}%`}}><div className="vx-gauge-ticks">{[0,30,60,90,120,150,180].map(n=><span key={n} style={{transform:`translate(-50%,-50%) rotate(${-135+n/180*270}deg) translateY(-56px)`}}>{n}</span>)}</div>
      <i className="vx-gauge-needle" style={{transform:`translateX(-50%) rotate(${angle}deg)`}}/><b>{speed}</b><small>km/h · SIM</small>
    </div>
  </div>;
}

export default function VehicleHero({ trip, meta }) {
  const [view,setView] = useState("outside");
  const [angle,setAngle] = useState(0);
  const [system,setSystem] = useState("battery");
  const [speed,setSpeed] = useState(0);
  const [soc,setSoc] = useState(Number(trip?.soc || 78));
  const [videoOpen,setVideoOpen] = useState(false);
  const vehicle = meta?.vehicles?.find(v => v.id === trip?.veh) || meta?.vehicles?.[0];
  const name = vehicle?.n || "Selected EV";
  const media = getVehicleMedia(vehicle?.id, name);
  const currentSystem = maintenance.find(x=>x.id===system) || maintenance[0];
  useEffect(() => {
    if (!videoOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => { if (event.key === "Escape") setVideoOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [videoOpen]);
  const capacity = Number(vehicle?.kwh || 40);
  const isScooter = !!vehicle?.two || /ather|scooter/i.test(name);
  const estimatedRange = useMemo(() => {
    const baseline = isScooter ? 105 : (capacity * 7.2);
    return Math.round(baseline * soc / 100 * (speed > 100 ? .9 : 1));
  }, [capacity, isScooter, soc, speed]);
  return <section className="vx-showroom-hero">
    <div className="vx-showroom-heading">
      <div><span className="vx-kicker">VOLT YATRA / VEHICLE STUDIO</span><h1>Meet your machine.<br/><em>Plan the miles ahead.</em></h1><p>Model-specific exterior and cabin imagery, a simulated cockpit and a real walkaround video for the selected vehicle.</p></div>
      <div className="vx-model-chip"><span className="vx-live-dot"/> {media.type} <b>{media.battery}</b></div>
    </div>
    <div className="vx-stage-grid">
      <div className="vx-stage-media">
        <div className="vx-media-toolbar"><div className="vx-tabs"><button className={view==="outside"?"active":""} onClick={()=>setView("outside")}>Exterior</button><button className={view==="inside"?"active":""} onClick={()=>setView("inside")}>Interior / cockpit</button></div><button className="vx-play-button" disabled={!media.video} onClick={()=>setVideoOpen(true)}>▶ Watch walkaround</button></div>
        {view === "outside" ? <div className="vx-image-stage vx-exterior-stage" style={{"--vx-tilt":`${angle}deg`}}><div className="vx-image-aura"/><img src={media.exterior} alt={`${media.title} exterior photograph`} loading="eager" referrerPolicy="no-referrer" onError={fallbackMedia}/><div className="vx-image-label"><b>{media.title}</b><small>Exterior · <a href={media.exteriorCredit} target="_blank" rel="noreferrer">image: {media.exteriorSource}</a></small></div></div> : <div className="vx-interior-stage">
          <img src={media.interior} alt={`${media.title} interior and dashboard photograph`} loading="eager" referrerPolicy="no-referrer" onError={fallbackMedia}/><a className="vx-interior-credit" href={media.interiorCredit} target="_blank" rel="noreferrer">Interior image: {media.interiorSource}</a>
          <div className="vx-cockpit-overlay"><div className="vx-cockpit-head"><span>VIRTUAL COCKPIT / DEMO</span><b>{media.family}</b></div><div className="vx-cockpit-gauges"><SpeedGauge speed={speed}/><div className="vx-battery-gauge"><div className="vx-battery-icon"><i style={{height:`${soc}%`}}/></div><strong>{soc}%</strong><small>Battery simulation</small><b>{estimatedRange} km</b><small>Estimated range</small></div></div><div className="vx-cockpit-controls"><label>Speed <b>{speed} km/h</b><input type="range" min="0" max="180" step="5" value={speed} onChange={e=>setSpeed(Number(e.target.value))}/></label><label>Battery <b>{soc}%</b><input type="range" min="5" max="100" value={soc} onChange={e=>setSoc(Number(e.target.value))}/></label></div></div>
        </div>}
        <div className="vx-view-footer"><span>{view==="outside"?"3D-style perspective viewer":"Interior image + interactive instrument simulation"}</span><label>Perspective <input aria-label="Image perspective angle" type="range" min="-12" max="12" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label></div>
      </div>
      <aside className="vx-model-panel">
        <span className="vx-kicker">SELECTED VEHICLE</span><h2>{media.title}</h2><p className="vx-model-desc">Vehicle profile from your VoltYatra trip selection. This model's image, interior, charging profile and media are shown together.</p>
        <div className="vx-spec-grid"><div><b>{vehicle?.kwh ?? "—"} kWh</b><small>Battery profile</small></div><div><b>{vehicle?.dc ?? "—"} kW</b><small>DC limit (preset)</small></div><div><b>{vehicle?.ac ?? "—"} kW</b><small>AC limit (preset)</small></div></div>
        <div className="vx-profile-row"><span>Connector profile</span><b>{(vehicle?.conn || []).join(" · ") || "See vehicle specification"}</b></div>
        <div className="vx-maintenance"><span className="vx-kicker">INTERIOR / MAINTENANCE EXPLORER</span><div className="vx-maintenance-tabs">{maintenance.map(m=><button key={m.id} className={system===m.id?"active":""} onClick={()=>{setSystem(m.id);setView("inside");}}>{m.name}</button>)}</div><p>{currentSystem.detail}</p></div>
        <div className="vx-disclaimer">Speed, battery slider and estimated range are simulated UI controls. Live vehicle readings require a supported OBD-II/CAN adapter and vehicle-specific integration.</div>
      </aside>
    </div>
    {videoOpen && <div className="vx-video-modal" role="dialog" aria-modal="true" aria-label={`${media.title} walkaround video`}><div className="vx-video-dialog"><div className="vx-video-top"><div><span className="vx-kicker">VEHICLE WALKAROUND / {media.videoSource}</span><b>{media.videoTitle}</b></div><button onClick={()=>setVideoOpen(false)} aria-label="Close video">✕</button></div><div className="vx-video-frame"><iframe src={`https://www.youtube-nocookie.com/embed/${media.video}?rel=0`} title={media.videoTitle} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/></div><p>Video is hosted by {media.videoSource} on YouTube. VoltYatra embeds the original publisher's video; it does not host or alter it.</p></div></div>}
  </section>;
}
