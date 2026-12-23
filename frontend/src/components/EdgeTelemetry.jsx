import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";

const initial = { station_id: "CHN-DEMO-01", station_name: "Demo charging hub", node_id: "RETRO-PHONE-01", led_state: "green", fault_code: "", queue_count: 0, solar_share_pct: 0, note: "" };

export default function EdgeTelemetry() {
  const [form, setForm] = useState(initial);
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [simState, setSimState] = useState("green");
  const [simCode, setSimCode] = useState("READY");
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const refresh = () => api.edgeTelemetry().then(setData).catch((e) => setMessage(e.message));
  useEffect(() => { refresh(); return () => streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const startCamera = async () => {
    try {
      setCameraError("");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch { setCameraError("Camera permission unavailable. Use HTTPS or localhost and allow camera access."); }
  };
  const stopCamera = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; if (videoRef.current) videoRef.current.srcObject = null; };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      await api.submitEdgeTelemetry({ ...form, queue_count: Number(form.queue_count), solar_share_pct: form.solar_share_pct === "" ? null : Number(form.solar_share_pct), fault_code: form.fault_code || null });
      setMessage("Station observation received and saved."); await refresh();
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  };
  const stations = data?.stations || [];
  const summary = data?.summary || {};
  const simLabel = simState === "green" ? "CHARGER READY" : simState === "amber" ? "CHECK CONNECTOR" : "CHARGER FAULT";
  return <div className="edge-page">
    <section className="panel card">
      <div className="card-h"><h1>VoltYatra Edge Telemetry</h1><span className="tag">Phone-as-a-node prototype</span></div>
      <p className="note">Repurpose an old smartphone at a charging hub to report visible warning indicators, display fault codes and queue conditions to VoltYatra.</p>
      <div className="stats edge-stats">
        <div className="stat"><span className="s">Stations monitored</span><span className="v">{summary.stations || 0}</span></div>
        <div className="stat"><span className="s">Fault alerts</span><span className="v">{summary.faults || 0}</span></div>
        <div className="stat"><span className="s">Warnings</span><span className="v">{summary.warnings || 0}</span></div>
        <div className="stat"><span className="s">Repurposed phone nodes</span><span className="v">{summary.repurposed_nodes || 0}</span></div>
      </div>
    </section>
    <section className="edge-metrics-grid" aria-label="Live telemetry summary">
      <div className="edge-metric"><span>01 / NETWORK</span><b>{summary.stations || 0}</b><small>Stations monitored</small><i className="metric-spark"/></div>
      <div className="edge-metric"><span>02 / ALERTS</span><b>{summary.faults || 0}</b><small>Fault observations</small><i className="metric-spark"/></div>
      <div className="edge-metric"><span>03 / WATCH</span><b>{summary.warnings || 0}</b><small>Warning observations</small><i className="metric-spark"/></div>
      <div className="edge-metric"><span>04 / CIRCULARITY</span><b>{summary.repurposed_nodes || 0}</b><small>Phone nodes registered</small><i className="metric-spark"/></div>
    </section>
    <section className="edge-simulator panel card">
      <div><span className="edge-kicker"><i/> CAMERA TEST BENCH</span><h2>Don't have a physical charger?</h2><p className="note">Use this simulated charger panel on your laptop. Point your OnePlus camera at the screen to demonstrate optical monitoring. This is a visual test target; it does not automatically classify the camera feed.</p>
        <div className="edge-sim-controls">
          <button type="button" className={simState === "green" ? "active" : ""} onClick={() => {setSimState("green");setSimCode("READY");}}>Green / Ready</button>
          <button type="button" className={simState === "amber" ? "active" : ""} onClick={() => {setSimState("amber");setSimCode("CHECK CONNECTOR");}}>Amber / Warning</button>
          <button type="button" className={simState === "red" ? "active" : ""} onClick={() => {setSimState("red");setSimCode("EARTH_FAULT");}}>Red / Fault</button>
        </div>
      </div>
      <div className={`edge-sim-screen ${simState}`}>
        <div className="sim-screen-top"><span>VY / CHARGER-01</span><span>SIMULATION</span></div>
        <div className="sim-led-row"><i/><i/><i/></div>
        <strong>{simLabel}</strong><b className="sim-error">{simCode}</b>
        <div className="sim-progress"><span/></div>
        <small>OUTPUT  ·  150 kW DC FAST CHARGER</small>
      </div>
    </section>
    <div className="two edge-two" id="edge-observe">
      <section className="panel card">
        <div className="card-h"><h2>Register a station observation</h2></div>
        <form className="edge-form" onSubmit={submit}>
          <label>Station ID<input required value={form.station_id} onChange={(e) => change("station_id", e.target.value)} /></label>
          <label>Station name<input required value={form.station_name} onChange={(e) => change("station_name", e.target.value)} /></label>
          <label>Repurposed phone node ID<input required value={form.node_id} onChange={(e) => change("node_id", e.target.value)} /></label>
          <label>Observed warning LED state<select value={form.led_state} onChange={(e) => change("led_state", e.target.value)}><option value="green">Green — normal</option><option value="amber">Amber — warning</option><option value="red">Red — fault</option><option value="unknown">Not visible / unknown</option></select></label>
          <label>Display fault code (if visible)<input placeholder="e.g. EARTH_FAULT / OVERVOLTAGE" value={form.fault_code} onChange={(e) => change("fault_code", e.target.value)} /></label>
          <div className="row2"><label>Queue count<input type="number" min="0" max="500" value={form.queue_count} onChange={(e) => change("queue_count", e.target.value)} /></label><label>Solar share % (reported)<input type="number" min="0" max="100" value={form.solar_share_pct} onChange={(e) => change("solar_share_pct", e.target.value)} /></label></div>
          <label>Observation notes<textarea rows="2" value={form.note} onChange={(e) => change("note", e.target.value)} placeholder="Optional context" /></label>
          <button className="btn-primary" disabled={busy}>{busy ? "Sending…" : "Send station telemetry"}</button>
          {message && <p className="note" role="status">{message}</p>}
        </form>
      </section>
      <section className="panel card">
        <div className="card-h"><h2>Old-phone camera node</h2><span className="tag">OPTICAL INPUT</span></div>
        <p className="note">Use the rear camera to frame the charger's status light or display. In this version, a person confirms the LED state and enters the visible error code; automatic AI/OCR recognition is a future integration. To connect a fault alert to the trip planner, use that charger's Open Charge Map numeric ID as the Station ID.</p>
        <div className="edge-camera-frame"><video ref={videoRef} autoPlay muted playsInline className="edge-video" /><span className="camera-corner tl"/><span className="camera-corner tr"/><span className="camera-corner bl"/><span className="camera-corner br"/><span className="camera-hud">CAM / REAR · LIVE PREVIEW</span></div>
        <div className="live-card-actions"><button type="button" className="btn-quiet" onClick={startCamera}>Start camera</button><button type="button" className="btn-quiet" onClick={stopCamera}>Stop camera</button></div>
        {cameraError && <p className="alert warn">{cameraError}</p>}
        <div className="edge-callout"><b>E-waste circularity</b><p className="note">One retired smartphone can become a low-cost station observation node. The current demo counts registered node IDs; it does not yet measure verified e-waste avoided.</p></div>
      </section>
    </div>
    <section className="panel card">
      <div className="card-h"><h2>Latest station health</h2><button className="btn-quiet" onClick={refresh}>Refresh</button></div>
      {stations.length === 0 ? <p className="note">No station telemetry submitted yet. Add a test observation above.</p> : <div className="edge-station-list">{stations.map((s) => <article className="live-row" key={s.station_id}>
        <span className={`edge-health ${s.led_state}`} />
        <div className="live-info"><b>{s.station_name}</b><span className="note">{s.station_id} · Node {s.node_id}</span><span className="note">{s.led_state.toUpperCase()} {s.fault_code ? `· ${s.fault_code}` : ""} · Queue: {s.queue_count} · Solar share: {s.solar_share_pct == null ? "Unknown" : `${s.solar_share_pct}%`}</span><span className="note">{new Date(s.created_at * 1000).toLocaleString("en-IN")}</span></div>
      </article>)}</div>}
      <p className="note">Safety note: a camera-observed LED is an alert signal, not proof that a charger is electrically safe or unsafe. Confirm faults with the charger operator before relying on a station. Solar share is self-reported until a verified energy-data feed is connected.</p>
    </section>
  </div>;
}
