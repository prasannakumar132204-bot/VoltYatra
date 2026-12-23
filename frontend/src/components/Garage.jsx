import React, { useEffect, useMemo, useState } from "react";
import VehicleHero from "./VehicleHero.jsx";
import { getVehicleMedia, VEHICLE_ORDER } from "./vehicleMedia.js";
import { fallbackMedia } from "./mediaFallback.js";

export default function Garage({ meta, trip, setTrip }) {
  const [selected,setSelected] = useState(trip?.veh || "nexon45");
  const [clip,setClip] = useState(null);
  const available = useMemo(()=>VEHICLE_ORDER.filter(id=>meta?.vehicles?.some(v=>v.id===id)),[meta]);
  useEffect(()=>{ if (trip?.veh && trip.veh !== selected) setSelected(trip.veh); },[trip?.veh]);
  useEffect(() => {
    if (!clip) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => { if (event.key === "Escape") setClip(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [clip]);
  const chooseVehicle = (id) => { setSelected(id); if (setTrip) setTrip(current => ({ ...current, veh:id })); };
  const activeVehicle = meta?.vehicles?.find(v=>v.id===selected) || meta?.vehicles?.[0];
  const activeMedia = getVehicleMedia(activeVehicle?.id,activeVehicle?.n);
  const videoModels = available.map(id=>({id, ...getVehicleMedia(id)})).filter((item)=>Boolean(item.video));
  return <div className="vx-garage-page">
    <section className="vx-stream-hero">
      <img className="vx-stream-hero-image" src={activeMedia.exterior} alt="" aria-hidden="true" onError={fallbackMedia} referrerPolicy="no-referrer" />
      <div className="vx-stream-copy"><span className="vx-kicker">VOLT YATRA ORIGINAL / EV SHOWROOM</span><h1>Your next drive<br/><em>starts here.</em></h1><p>Explore the actual model gallery, cabin imagery and walkaround video for every supported vehicle in your trip profile.</p><div className="vx-stream-actions"><a href="#plan" className="vx-stream-primary">Plan a trip</a><button disabled={!activeMedia.video} onClick={()=>setClip(activeMedia)}>▶ Play vehicle film</button></div><div className="vx-stream-meta"><span>{activeMedia.title}</span><i/> <span>{activeMedia.type}</span><i/> <span>{activeMedia.battery} pack profile</span></div><button className="vx-use-vehicle" onClick={()=>{if(setTrip)setTrip(current=>({...current,veh:selected}));window.location.hash="plan";}}>Use {activeMedia.family} for trip planning →</button></div>
    </section>

    <section className="vx-stream-section">
      <div className="vx-rail-heading"><div><span className="vx-kicker">THE VOLTYATRA GARAGE</span><h2>Choose your vehicle</h2></div><span>Model-specific imagery</span></div>
      <div className="vx-vehicle-rail">{available.map(id=>{const v=meta.vehicles.find(x=>x.id===id);const m=getVehicleMedia(id,v?.n);return <button key={id} className={`vx-vehicle-tile ${selected===id?"active":""}`} onClick={()=>chooseVehicle(id)}><img src={m.exterior} alt={`${m.title} exterior`} loading="lazy" referrerPolicy="no-referrer" onError={fallbackMedia}/><span className="vx-tile-shade"/><span className="vx-tile-copy"><b>{m.title}</b><small>{m.type} · {m.battery}</small></span><i>＋</i></button>;})}</div>
    </section>

    {activeVehicle && <VehicleHero key={selected} trip={{veh:selected,soc:78}} meta={meta}/>}

    <section className="vx-trust-showcase">
      <div className="vx-trust-image"><img src="/station-trust-3d.png" alt="3D concept visual of a modern EV charging station with solar canopy and charging bays" onError={fallbackMedia}/><span className="vx-image-stamp">3D NETWORK VISUAL / CONCEPT</span></div>
      <div className="vx-trust-copy"><span className="vx-kicker">STATION TRUST / BEYOND THE PIN</span><h2>See the station.<br/><em>Understand the trust.</em></h2><p>VoltYatra combines provider source, source update or field-check date, connector evidence and recent community observations. The 3D scene is an illustrative charging-hub visual, not a photograph of a specific station.</p><div className="vx-trust-points"><span>01 · Source provenance</span><span>02 · Verification freshness</span><span>03 · Connector evidence</span><span>04 · Community observations</span></div><a href="#command" className="vx-stream-primary">Open station trust centre →</a></div>
    </section>

    <section className="vx-stream-section">
      <div className="vx-rail-heading"><div><span className="vx-kicker">WATCH / EXPLORE</span><h2>Vehicle films & walkarounds</h2></div><span>Publisher-hosted videos</span></div>
      <div className="vx-video-rail">{videoModels.map(m=><button key={m.id} className="vx-video-tile" onClick={()=>setClip(m)}><div className="vx-video-thumb"><img src={`https://img.youtube.com/vi/${m.video}/hqdefault.jpg`} alt={`${m.title} video thumbnail`} loading="lazy" referrerPolicy="no-referrer" onError={fallbackMedia}/><span className="vx-video-play">▶</span><small>WALKAROUND</small></div><b>{m.videoTitle}</b><span>{m.videoSource} · YouTube</span></button>)}</div>
    </section>

    <section className="vx-stream-section vx-trust-mini-grid"><article><span className="vx-kicker">LIVE DIRECTORY</span><h3>Charger network</h3><p>Search the four Tamil Nadu metro areas and inspect source-backed station records.</p><a href="#plan">Open trip map →</a></article><article><span className="vx-kicker">EDGE LAB</span><h3>Station observation</h3><p>Use a phone camera and the LED test bench for operator-confirmed station observations.</p><a href="#edge">Open Edge Lab →</a></article><article><span className="vx-kicker">ENERGY INTELLIGENCE</span><h3>Trip cost & range</h3><p>Compare energy, tariff assumptions and vehicle-aware range scenarios.</p><a href="#command">Open Command Centre →</a></article></section>

    {clip&&<div className="vx-video-modal" role="dialog" aria-modal="true" aria-label={`${clip.title} video`}><div className="vx-video-dialog"><div className="vx-video-top"><div><span className="vx-kicker">VOLT YATRA / VEHICLE FILM</span><b>{clip.videoTitle}</b></div><button onClick={()=>setClip(null)} aria-label="Close video">✕</button></div><div className="vx-video-frame"><iframe src={`https://www.youtube-nocookie.com/embed/${clip.video}?autoplay=1&rel=0`} title={clip.videoTitle} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/></div><p>Embedded from {clip.videoSource}; video content remains hosted by its publisher.</p></div></div>}
  </div>;
}
