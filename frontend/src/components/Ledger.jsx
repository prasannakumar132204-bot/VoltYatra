import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { ScoreChip } from "./bits.jsx";
import { agoShort } from "../format.js";

export default function Ledger({ refreshKey, onCharger }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [q, setQ] = useState("");
  const [net, setNet] = useState("");
  const [band, setBand] = useState("");
  const [sort, setSort] = useState({ k: "score", dir: 1 });
  const hour = new Date().getHours();

  useEffect(() => {
    api.ledger(hour).then(setData).catch((e) => setErr(e.message));
  }, [refreshKey, hour]);

  const rows = useMemo(() => {
    if (!data) return [];
    const key = { score: (x) => x.score.score, name: (x) => x.name, net: (x) => x.netName, kw: (x) => x.kw, last: (x) => x.score.lastOk || 0, reps: (x) => x.reports30 }[sort.k];
    return data.chargers
      .filter((x) => (!q || (x.name + " " + x.place).toLowerCase().includes(q.toLowerCase())) && (!net || x.net === net) && (!band || x.score.band === band))
      .sort((a, b) => { const A = key(a), B = key(b); return (A > B ? 1 : A < B ? -1 : 0) * sort.dir; });
  }, [data, q, net, band, sort]);

  const th = (k, l) => (
    <th><button type="button" onClick={() => setSort((s) => ({ k, dir: s.k === k ? -s.dir : 1 }))}>
      {l}{sort.k === k ? (sort.dir > 0 ? " (low first)" : " (high first)") : ""}
    </button></th>
  );

  if (err) return <div className="panel error-box"><h2>Could not load the ledger</h2><p className="note">{err}</p></div>;
  if (!data) return <div className="panel card"><div className="skeleton" /></div>;

  return (
    <>
      <div className="panel card" style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 34 }}>Charger ledger</h1>
        <p className="lead">Every charger in the network with its live reliability score. Charge point operators and state EV cells can use this view to see which sites fail most often and fix them first.</p>
        <div style={{ marginTop: 16 }}>
          <div className="label">Average score by network, this hour</div>
          <div className="netbars">
            {data.networks.filter((n) => n.count).map((n) => {
              const b = n.avg >= 80 ? "good" : n.avg >= 50 ? "warn" : "bad";
              return (
                <div className="netbar" key={n.code}>
                  <span>{n.name} <span className="note">({n.count})</span></span>
                  <span className="track"><span className="fill" style={{ width: `${n.avg}%`, background: `var(--${b})` }} /></span>
                  <span className="num" style={{ textAlign: "right" }}>{Math.round(n.avg)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="panel card">
        <div className="tools">
          <div className="field"><label htmlFor="lg-q">Search</label><input type="search" id="lg-q" placeholder="Town or site name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="field"><label htmlFor="lg-net">Network</label>
            <select id="lg-net" value={net} onChange={(e) => setNet(e.target.value)}>
              <option value="">All networks</option>
              {data.networks.filter((n) => n.count).map((n) => <option key={n.code} value={n.code}>{n.name}</option>)}
            </select></div>
          <div className="field"><label htmlFor="lg-band">Score</label>
            <select id="lg-band" value={band} onChange={(e) => setBand(e.target.value)}>
              <option value="">All scores</option><option value="bad">Below 50</option><option value="warn">50 to 79</option><option value="good">80 and above</option>
            </select></div>
          <span className="note">{rows.length} of {data.chargers.length} chargers</span>
        </div>
        <div className="tt-wrap">
          <table className="ledger">
            <thead><tr>{th("name", "Charger")}<th>Place</th>{th("net", "Network")}{th("kw", "kW")}{th("score", "Score")}<th>Confidence</th>{th("last", "Last worked")}{th("reps", "Reports, 30 days")}</tr></thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.id}>
                  <td><button type="button" className="linkbtn strong" onClick={() => onCharger(x.id)}>{x.name}</button></td>
                  <td>{x.place}</td><td>{x.netName}</td><td className="num">{x.kw}</td>
                  <td><ScoreChip score={x.score} /></td><td>{x.score.conf}</td>
                  <td className="num">{agoShort(x.score.lastOk)}</td><td className="num">{x.reports30}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
