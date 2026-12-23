import React from "react";
import { fmtMin, pad } from "../format.js";

export default function Insights({ data, toName, onHour }) {
  if (!data) {
    return (
      <div className="insights" aria-busy="true">
        {[0, 1, 2, 3].map((i) => <div className="panel card" key={i}><div className="skeleton" /></div>)}
      </div>
    );
  }
  return (
    <div className="insights">
      {data.briefing && <Briefing b={data.briefing} />}
      {data.simulation && <Simulation s={data.simulation} toName={toName} />}
      <Departures d={data.departures} onHour={onHour} />
      <WhatIf w={data.whatIf} through={data.straightThrough} />
    </div>
  );
}

function Briefing({ b }) {
  return (
    <div className="panel card brief">
      <div className="card-h"><h2>Trip briefing</h2><span className="note">{b.source === "gemini" ? "Gemini Flash-Lite" : "Built-in summary"}</span></div>
      {b.paragraphs.map((t, i) => <p key={i}>{t}</p>)}
      <p className="foot">
        {b.source === "gemini"
          ? "Written by Gemini Flash-Lite from the plan data only. Check figures against the trip sheet."
          : "Written from the plan data. Add a Gemini API key on the server to have Gemini Flash-Lite phrase it; this text stays as the fallback."}
      </p>
    </div>
  );
}

function Simulation({ s, toName }) {
  const mx = Math.max(1, ...s.hist.bins);
  return (
    <div className="panel card">
      <div className="card-h"><h2>Stranding test</h2><span className="note">{s.runs.toLocaleString("en-IN")} simulated trips</span></div>
      <div className="mc-big">{(s.successRate * 100).toFixed(1)}%</div>
      <div className="note">of simulated trips reach {toName}. Each run varies energy use by about 6% and lets each charger fail with its own probability.</div>
      <div className="hist" aria-hidden="true">{s.hist.bins.map((b, i) => <span key={i} style={{ height: `${(b / mx) * 100}%` }} />)}</div>
      <div className="note" style={{ display: "flex", justifyContent: "space-between" }}><span>{s.hist.lo}%</span><span>arrival battery</span><span>{s.hist.hi}%</span></div>
      <p className="foot">Middle 80% of arrivals: {Math.round(s.p10)}% to {Math.round(s.p90)}%. Backup charger used in {Math.round(s.backupUsedRate * 100)}% of runs.</p>
    </div>
  );
}

function Departures({ d, onHour }) {
  if (!d || !d.rows.length) return <div className="panel card"><h2>Best time to leave</h2><p className="note">No feasible departure on this route.</p></div>;
  const mx = Math.max(...d.rows.map((r) => r.totalMin));
  const best = d.rows.find((r) => r.hour === d.best);
  return (
    <div className="panel card">
      <div className="card-h"><h2>Best time to leave</h2><span className="note">Same route, same day</span></div>
      <div className="bars">
        {d.rows.map((r) => (
          <button type="button" key={r.hour} className={`bar${r.hour === d.best ? " best" : ""}${r.hour === d.current ? " current" : ""}`}
            onClick={() => onHour(r.hour)} aria-label={`Leave at ${pad(r.hour)}:00, ${fmtMin(r.totalMin)}, confidence ${Math.round(r.conf * 100)}%`}>
            <span className="num">{pad(r.hour)}:00</span>
            <span className="track"><span className="fill" style={{ width: `${(r.totalMin / mx) * 100}%` }} /></span>
            <span className="num">{fmtMin(r.totalMin)}</span>
          </button>
        ))}
      </div>
      <p className="foot">Leaving at {pad(best.hour)}:00 is quickest overall with {Math.round(best.conf * 100)}% confidence. Evening peaks make city chargers busier. Tap a time to use it.</p>
    </div>
  );
}

function Through({ t }) {
  if (!t || t.currentStops === 0) return null;
  if (t.possible) {
    return <div className="through">Leave with <b>{t.needSoc}%</b> or more and you can drive straight through without charging.</div>;
  }
  if (t.stopsAtFull != null && t.stopsAtFull < t.currentStops) {
    return <div className="through">Starting at <b>100%</b> cuts the trip to <b>{t.stopsAtFull}</b> charging stop{t.stopsAtFull === 1 ? "" : "s"}.</div>;
  }
  const n = t.stopsAtFull != null ? t.stopsAtFull : t.currentStops;
  return <div className="through">Even from <b>100%</b> this trip needs <b>{n}</b> charging stop{n === 1 ? "" : "s"}; the battery cannot cover <b>{t.needSoc}%</b> in one go.</div>;
}

function WhatIf({ w, through }) {
  return (
    <div className="panel card">
      <div className="card-h"><h2>What if</h2><span className="note">Energy for this route: {w.baseKwh.toFixed(1)} kWh</span></div>
      <Through t={through} />
      <div className="wi">
        {w.rows.length ? w.rows.map((r) => (
          <div className="wi-row" key={r.label}>
            <span>{r.label}</span>
            <span className={`num ${r.dKwh < 0 ? "pos" : "neg"}`}>{r.dKwh < 0 ? "" : "+"}{r.dKwh.toFixed(1)} kWh &middot; {r.dBattery > 0 ? "+" : ""}{r.dBattery}% battery</span>
          </div>
        )) : <p className="note">No changes to compare.</p>}
      </div>
      <p className="foot">Positive battery change means you arrive with more charge.</p>
    </div>
  );
}
