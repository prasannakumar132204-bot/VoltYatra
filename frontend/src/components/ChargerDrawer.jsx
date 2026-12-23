import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { ScoreChip } from "./bits.jsx";
import { ago, pad, rupee } from "../format.js";

export default function ChargerDrawer({ id, hour, vehicle, onClose, onReported }) {
  const [c, setC] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState(null);
  const closeBtn = useRef(null);

  useEffect(() => {
    let live = true;
    setC(null); setErr(null);
    api.charger(id, hour).then((d) => live && setC(d)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [id, hour]);

  useEffect(() => {
    const prev = document.activeElement;
    closeBtn.current && closeBtn.current.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev && prev.focus && prev.focus(); };
  }, [onClose]);

  async function report(status) {
    setBusy(true);
    try {
      let encoded = null;
      if (photo) {
        if (photo.size > 2 * 1024 * 1024) throw new Error("Photo exceeds 2 MiB.");
        const bytes = new Uint8Array(await photo.arrayBuffer());
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        encoded = btoa(binary);
      }
      const res = await api.report(id, status, hour, description, encoded);
      onReported(c, status, res);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  const fits = c && (vehicle.two ? (c.conn.includes("LECCS") || c.conn.includes("15A")) : (c.conn.includes("CCS2") || c.conn.includes("Type2")));

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="d-title">
        <button type="button" className="dclose" ref={closeBtn} onClick={onClose}>Close</button>
        {!c && !err && <p className="note">Loading charger...</p>}
        {err && <div className="alert">{err}</div>}
        {c && <>
          <div><div className="label">{c.siteName} &middot; {c.place}</div><h2 id="d-title">{c.name}</h2></div>
          <div className="big-score">
            <span className="v">{c.score.score}</span>
            <div><ScoreChip score={c.score} /><div className="note" style={{ marginTop: 4 }}>{c.score.conf} confidence &middot; {ago(c.score.lastOk)}</div></div>
          </div>
          {c.score.recentFault && <div className="alert">Latest available status is not working. This charger is excluded from new plans.</div>}
          {!fits && <div className="alert warn">This charger has no connector for the {vehicle.n}.</div>}
          <dl className="kv">
            <dt>Network</dt><dd>{c.netName} <span className="note">({c.netKind})</span></dd>
            <dt>Power</dt><dd className="num">{c.kw} kW</dd>
            <dt>Connectors</dt><dd>{c.conn.join(", ")}</dd>
            <dt>Price</dt><dd className="num">{rupee(c.price)} per kWh</dd>
            <dt>Works when tried</dt><dd className="num">{Math.round(c.score.pWork * 100)}%</dd>
            <dt>Free at {pad(hour)}:00</dt><dd className="num">{Math.round(c.score.pFree * 100)}%</dd>
            <dt>Reports, 30 days</dt><dd className="num">{c.reports30}</dd>
          </dl>
          <div>
            <div className="label" style={{ marginBottom: 6 }}>Last 30 days of reports</div>
            <div className="timeline" aria-label="Report history">{c.history.map((d, i) => <span key={i} className={d} />)}</div>
            <div className="legend" style={{ marginTop: 6 }}>
              <span><i style={{ background: "var(--good)", borderRadius: 1 }} />worked</span>
              <span><i style={{ background: "var(--bad)", borderRadius: 1 }} />not working</span>
              <span><i style={{ background: "var(--warn)", borderRadius: 1 }} />occupied</span>
            </div>
          </div>
          <div>
            <div className="label" style={{ marginBottom: 8 }}>Were you just here?</div>
            <label>Description (optional)<textarea value={description} maxLength={1000} onChange={e => setDescription(e.target.value)} /></label>
            <label>Supporting photo (JPEG/PNG, up to 2 MiB)<input type="file" accept="image/jpeg,image/png" onChange={e => setPhoto(e.target.files[0] || null)} /></label>
            <div className="rep">
              <button type="button" disabled={busy} onClick={() => report("ok")}>Worked</button>
              <button type="button" disabled={busy} onClick={() => report("slow")}>Slow</button>
              <button type="button" disabled={busy} className="down" onClick={() => report("down")}>Not working</button>
              <button type="button" disabled={busy} onClick={() => report("occ")}>Occupied</button>
            </div>
            <p className="note" style={{ margin: "8px 0 0" }}>Your report updates the score at once and re-plans any trip that uses this charger. One report per charger every 30 minutes.</p>
          </div>
        </>}
      </aside>
    </>
  );
}
