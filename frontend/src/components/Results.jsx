import React from "react";
import { Stone, ScoreChip } from "./bits.jsx";
import { fmtMin, rupee, clockAt } from "../format.js";

export function Verdict({ route, trip, meta, ms }) {
  const veh = meta.vehicles.find((v) => v.id === trip.veh);
  const from = meta.towns.find((t) => t.code === trip.from).name;
  const to = meta.towns.find((t) => t.code === trip.to).name;
  const head = (
    <div className="verdict-top">
      <span className="label">{veh.n} &middot; {Math.round(route.km)} km {route.name}</span>
      {ms != null && <span className="updated">Planned in {ms} ms</span>}
    </div>
  );
  const p = route.plan;
  if (!p) {
    return (
      <div className="panel verdict">{head}<h1>This trip cannot be planned safely yet</h1><div className="alert">{route.tip}</div></div>
    );
  }
  const n = p.stops.length;
  const stopsTxt = n === 0 ? "no charging stop needed" : n === 1 ? "one charging stop" : `${n} charging stops`;
  const petrol = (route.km / 15) * 101;
  return (
    <div className="panel verdict">
      {head}
      <h1>{from} to {to}: {stopsTxt}, arrive with {Math.round(p.arrDest)}%</h1>
      {p.warning && <div className="alert warn">{p.warning}</div>}
      <div className="stats">
        <Stat l="Arrival battery" v={`${Math.round(p.arrDest)}%`} s={`target ${trip.minArr}% or more`} />
        <Stat l="Trip confidence" v={`${Math.round(p.conf * 100)}%`} s="chance every stop or its backup works" />
        <Stat l="Total time" v={fmtMin(p.totalMin)} s={`${fmtMin(p.chargeMin)} of it charging`} />
        <Stat l="Energy used" v={`${route.kwh.toFixed(1)} kWh`} s={`${Math.round((route.kwh / route.km) * 1000)} Wh per km`} />
        <Stat l="Charging cost" v={rupee(p.cost)} s={`petrol car about ${rupee(petrol)}`} />
      </div>
    </div>
  );
}

function Stat({ l, v, s }) {
  return <div className="stat"><span className="label">{l}</span><span className="v">{v}</span><span className="s">{s}</span></div>;
}

export function RouteOptions({ routes, sel, onSelect }) {
  return (
    <div className="routes" role="group" aria-label="Route options">
      {routes.map((r, i) => (
        <button type="button" key={i} className="ropt" aria-pressed={i === sel} onClick={() => onSelect(i)}>
          <span>{r.recommended && <span className="tag">Recommended</span>}{!r.plan && <span className="tag off">Not feasible</span>}</span>
          <span className="t">{r.name}</span>
          <span className="m">
            <span>{Math.round(r.km)} km</span>
            {r.plan && <>
              <span>{fmtMin(r.plan.totalMin)}</span>
              <span>{r.plan.stops.length} stop{r.plan.stops.length === 1 ? "" : "s"}</span>
              <span>confidence {Math.round(r.plan.conf * 100)}%</span>
            </>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function TripSheet({ route, trip, meta, onCharger, onCopySheet, onCopyLink }) {
  const p = route.plan;
  const veh = meta.vehicles.find((v) => v.id === trip.veh);
  const from = route.path[0].name, to = route.path[route.path.length - 1].name;
  return (
    <>
      <div className="card-h">
        <h2>Trip sheet</h2>
        <div className="sheet-actions">
          <button type="button" className="btn-quiet" onClick={onCopySheet}>Copy trip sheet</button>
          <button type="button" className="btn-quiet" onClick={onCopyLink}>Copy link</button>
        </div>
      </div>
      {!veh.two && <p className="note" style={{ margin: "-4px 0 8px" }}>Charge stops include 6 min to park and plug in.</p>}
      <div className="tt-wrap">
        <table className="tt">
          <thead><tr><th>Km</th><th>Time</th><th>Place</th><th>Battery</th></tr></thead>
          <tbody>
            <tr><td className="n">0</td><td className="n">{clockAt(trip.dep, 0)}</td><td><div className="place">{from}</div><div className="sub">Leave with {trip.soc}%</div></td><td className="n">{trip.soc}%</td></tr>
            {p.stops.map((s, i) => (
              <tr key={s.charger.id + i}>
                <td className="n">{Math.round(s.pos)}</td>
                <td className="n">{clockAt(trip.dep, s.arriveMin)}<div className="sub">{fmtMin(s.stopMin)}</div></td>
                <td>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <Stone n={i + 1} />
                    <div style={{ minWidth: 0 }}>
                      <button type="button" className="linkbtn strong" onClick={() => onCharger(s.charger.id)}>{s.charger.name}</button>
                      <div className="sub"><ScoreChip score={s.charger.score} /> &nbsp;{s.charger.netName}, {Math.round(s.power)} kW, {rupee(s.cost)}</div>
                      <div className="sub">
                        {s.backup ? <>Backup: <button type="button" className="linkbtn" onClick={() => onCharger(s.backup.charger.id)}>{s.backup.charger.name}</button>, {Math.round(s.backup.dist)} km {s.backup.ahead ? "ahead" : "back"}, score {s.backup.charger.score.score}</>
                          : <span style={{ color: "var(--bad)" }}>No backup in range</span>}
                      </div>
                      {s.skipped && <div className="why">Chosen over {s.skipped.charger.name} (score {s.skipped.charger.score.score}), which is {Math.round(Math.abs(s.skipped.pos - s.pos))} km {s.skipped.pos < s.pos ? "earlier" : "later"}.</div>}
                    </div>
                  </div>
                </td>
                <td className="n">{Math.round(s.arr)}% <span style={{ color: "var(--ink-3)" }}>to</span> {s.dep}%</td>
              </tr>
            ))}
            <tr><td className="n">{Math.round(route.km)}</td><td className="n">{clockAt(trip.dep, p.destMin)}</td><td><div className="place">{to}</div><div className="sub">Arrive</div></td><td className="n">{Math.round(p.arrDest)}%</td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

export function BatteryChart({ route, reserve = 10 }) {
  const W = 900, H = 320, L = 46, R = 16, T = 14, mid = 210, eb0 = 232, eb1 = 292;
  const total = route.km;
  const X = (x) => L + (x / total) * (W - L - R);
  const Y = (s) => T + ((100 - s) / 100) * (mid - T);
  const soc = route.series.soc, elev = route.series.elev;
  const maxEl = Math.max(400, ...elev.map((e) => e[1]));
  const EY = (z) => eb1 - (Math.max(0, z) / maxEl) * (eb1 - eb0);
  const step = total > 400 ? 100 : total > 150 ? 50 : 20;
  const ticks = [];
  for (let k = 0; k <= total; k += step) ticks.push(k);
  const elevPath = `M${X(0)},${eb1} ` + elev.map((e) => `L${X(e[0]).toFixed(1)},${EY(e[1]).toFixed(1)}`).join(" ") + ` L${X(total)},${eb1} Z`;
  const up = soc.map((q) => `${X(q[0]).toFixed(1)},${Y(Math.min(100, q[1] + q[2])).toFixed(1)}`);
  const dn = soc.map((q) => `${X(q[0]).toFixed(1)},${Y(Math.max(0, q[1] - q[2])).toFixed(1)}`).reverse();
  const end = soc[soc.length - 1];
  const stops = route.plan ? route.plan.stops : [];
  const destName = route.path[route.path.length - 1].name;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Battery level and elevation along the route">
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}><line className="c-grid" x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text className="c-axis" x={L - 8} y={Y(v) + 4} textAnchor="end">{v}%</text></g>
      ))}
      {ticks.map((k) => <text key={k} className="c-axis" x={X(k)} y={H - 6} textAnchor="middle">{k} km</text>)}
      <path className="c-elev" d={elevPath} />
      <text className="c-axis" x={L - 8} y={eb0 + 4} textAnchor="end">{Math.round(maxEl)} m</text>
      <text className="c-axis" x={L - 8} y={eb1} textAnchor="end">0 m</text>
      <polygon className="c-band" points={up.concat(dn).join(" ")} />
      <line className="c-res" x1={L} x2={W - R} y1={Y(reserve)} y2={Y(reserve)} />
      <text className="c-lab" x={W - R} y={Y(reserve) - 5} textAnchor="end">{reserve}% reserve</text>
      {stops.map((st, i) => (
        <g key={i}>
          <line className="c-stop" x1={X(st.pos)} x2={X(st.pos)} y1={T} y2={mid} />
          <g transform={`translate(${X(st.pos) - 8},${mid + 2})`}>
            <path d="M1 18V7.5a7 7 0 0 1 14 0V18z" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.2" />
            <path d="M1.6 7.5a6.4 6.4 0 0 1 12.8 0v1.2H1.6z" fill="var(--cap)" />
            <text x="8" y="16" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="var(--ink)">{i + 1}</text>
          </g>
        </g>
      ))}
      <polyline className="c-soc" points={soc.map((q) => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(" ")} />
      {end && <>
        <circle cx={X(end[0])} cy={Y(end[1])} r="4" fill="var(--ink)" />
        <text className="c-lab" x={X(end[0]) - 8} y={Y(end[1]) - 9} textAnchor="end">{Math.round(end[1])}% at {destName}</text>
      </>}
    </svg>
  );
}
