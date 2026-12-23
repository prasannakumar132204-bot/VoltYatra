import React from "react";

export default function TripForm({ meta, trip, setTrip, onDemo }) {
  const veh = meta.vehicles.find((v) => v.id === trip.veh) || meta.vehicles[0];
  const towns = [...meta.towns].sort((a, b) => a.name.localeCompare(b.name));
  const set = (patch) => setTrip({ ...trip, ...patch });

  return (
    <form className="panel form" onSubmit={(e) => e.preventDefault()} autoComplete="off">
      <h2>Trip sheet</h2>
      <div className="field">
        <span className="lab">Try a demo trip</span>
        <div className="demos">
          {meta.demos.map((d, i) => (
            <button type="button" className="chip" key={d.label} onClick={() => onDemo(i)}>{d.label}</button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-veh">Vehicle</label>
        <select id="f-veh" value={trip.veh} onChange={(e) => {
          const v = meta.vehicles.find((x) => x.id === e.target.value);
          set(v.two ? { veh: v.id, pax: Math.min(trip.pax, 2), lug: Math.min(trip.lug, 10), ac: false } : { veh: v.id });
        }}>
          {meta.vehicles.map((v) => <option key={v.id} value={v.id}>{v.n}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor="f-from">From</label>
        <select id="f-from" value={trip.from} onChange={(e) => set({ from: e.target.value })}>
          {towns.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="f-to">To</label>
        <select id="f-to" value={trip.to} onChange={(e) => set({ to: e.target.value })}>
          {towns.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
        <button type="button" className="swap" onClick={() => set({ from: trip.to, to: trip.from })}>Swap start and destination</button>
      </div>

      <div className="field">
        <label htmlFor="f-dep">Departure</label>
        <input type="datetime-local" id="f-dep" value={trip.dep} onChange={(e) => e.target.value && set({ dep: e.target.value })} />
      </div>

      <div className="field">
        <div className="rangehead"><label htmlFor="f-soc">Battery now</label><span className="num">{trip.soc}%</span></div>
        <input type="range" id="f-soc" min="10" max="100" step="1" value={trip.soc} onChange={(e) => set({ soc: +e.target.value })} />
      </div>
      <div className="field">
        <div className="rangehead"><label htmlFor="f-min">Arrive with at least</label><span className="num">{trip.minArr}%</span></div>
        <input type="range" id="f-min" min="5" max="40" step="1" value={trip.minArr} onChange={(e) => set({ minArr: +e.target.value })} />
      </div>

      <div className="row2">
        <div className="field">
          <span className="lab" id="l-pax">People on board</span>
          <div className="stepper" role="group" aria-labelledby="l-pax">
            <button type="button" aria-label="One fewer person" onClick={() => set({ pax: Math.max(1, trip.pax - 1) })}>&minus;</button>
            <output>{trip.pax}</output>
            <button type="button" aria-label="One more person" onClick={() => set({ pax: Math.min(veh.two ? 2 : 7, trip.pax + 1) })}>+</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="f-lug">Luggage (kg)</label>
          <input type="number" id="f-lug" min="0" max="300" step="5" inputMode="numeric" value={trip.lug}
            onChange={(e) => set({ lug: Math.max(0, Math.min(300, +e.target.value || 0)) })} />
        </div>
      </div>

      <div className="field">
        <span className="lab" id="l-ac">Air conditioning</span>
        <div className="seg" role="group" aria-labelledby="l-ac">
          <button type="button" disabled={veh.two} aria-pressed={trip.ac} onClick={() => set({ ac: true })}>On</button>
          <button type="button" disabled={veh.two} aria-pressed={!trip.ac} onClick={() => set({ ac: false })}>Off</button>
        </div>
      </div>

      <div className="field">
        <span className="lab" id="l-style">Driving style</span>
        <div className="seg" role="group" aria-labelledby="l-style">
          {[["eco", "Eco 70"], ["normal", "Normal 85"], ["fast", "Fast 100"]].map(([k, l]) => (
            <button type="button" key={k} aria-pressed={trip.style === k} onClick={() => set({ style: k })}>{l}</button>
          ))}
        </div>
        <span className="note">Highway speed cap in km/h.</span>
      </div>

      <div className="field">
        <div className="rangehead"><label htmlFor="f-health">Battery health</label><span className="num">{trip.health}%</span></div>
        <input type="range" id="f-health" min="70" max="100" step="1" value={trip.health} onChange={(e) => set({ health: +e.target.value })} />
      </div>
      <p className="note" style={{ margin: 0 }}>The plan updates as you change any value.</p>
    </form>
  );
}
