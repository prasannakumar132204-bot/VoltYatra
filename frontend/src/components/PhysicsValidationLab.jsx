import React, { useEffect, useMemo, useState } from "react";

const request = async (path, options = {}) => {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.detail || payload.message || `Request failed (${response.status})`);
  return payload;
};

const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const fmt = (value, digits = 1) => Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";

function Field({ label, hint, children }) {
  return <label className="physics-field">
    <span className="physics-field-label">{label}</span>
    {children}
    {hint && <small>{hint}</small>}
  </label>;
}

function Metric({ label, value, note }) {
  return <div className="physics-metric">
    <span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}
  </div>;
}

export default function PhysicsValidationLab() {
  const [meta, setMeta] = useState(null);
  const [chargers, setChargers] = useState([]);
  const [selectedCharger, setSelectedCharger] = useState("");
  const [vehicle, setVehicle] = useState("nexon45");
  const [passengers, setPassengers] = useState("1");
  const [luggage, setLuggage] = useState("0");
  const [distance, setDistance] = useState("25");
  const [speed, setSpeed] = useState("70");
  const [acOn, setAcOn] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [mass, setMass] = useState("");
  const [startElevation, setStartElevation] = useState("0");
  const [endElevation, setEndElevation] = useState("120");
  const [temperature, setTemperature] = useState("32");
  const [road, setRoad] = useState("highway");
  const [prediction, setPrediction] = useState(null);
  const [reliability, setReliability] = useState(null);
  const [validation, setValidation] = useState(null);
  const [csvText, setCsvText] = useState("");
  const [csvName, setCsvName] = useState("");
  const [busy, setBusy] = useState(false);
  const [reliabilityBusy, setReliabilityBusy] = useState(false);
  const [validationBusy, setValidationBusy] = useState(false);
  const [predictionError, setPredictionError] = useState("");
  const [reliabilityError, setReliabilityError] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    let active = true;
    request("/api/meta").then(data => { if (active) { setMeta(data); if (data?.vehicles?.[0]) setVehicle(data.vehicles[0].id); } })
      .catch(err => { if (active) setPredictionError(`Vehicle information could not be loaded: ${err.message}`); });
    request("/api/chargers").then(data => {
      if (!active) return;
      const rows = Array.isArray(data) ? data : (data?.chargers || []);
      setChargers(rows);
      if (rows[0]) setSelectedCharger(String(rows[0].id));
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const selectedVehicle = useMemo(() => (meta?.vehicles || []).find(v => v.id === vehicle), [meta, vehicle]);

  async function calculate() {
    setPredictionError("");
    const tripKm = number(distance, NaN);
    const avgSpeed = number(speed, NaN);
    const passengerCount = number(passengers, NaN);
    const luggageKg = number(luggage, NaN);
    if (!Number.isFinite(tripKm) || tripKm <= 0 || tripKm > 500) {
      setPredictionError("Enter a trip distance greater than 0 and no more than 500 km.");
      return;
    }
    if (!Number.isFinite(avgSpeed) || avgSpeed <= 1 || avgSpeed > 200) {
      setPredictionError("Enter an average speed between 2 and 200 km/h.");
      return;
    }
    if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 8) {
      setPredictionError("Choose between 1 and 8 people travelling.");
      return;
    }
    if (!Number.isFinite(luggageKg) || luggageKg < 0 || luggageKg > 500) {
      setPredictionError("Enter luggage weight between 0 and 500 kg.");
      return;
    }
    if (mass.trim() && (!Number.isFinite(number(mass, NaN)) || number(mass) <= 100 || number(mass) > 5000)) {
      setPredictionError("Vehicle mass override must be between 101 and 5,000 kg.");
      return;
    }
    setBusy(true);
    setPrediction(null);
    try {
      const result = await request("/api/r2/predict", {
        method: "POST",
        body: JSON.stringify({
          vehicle_id: vehicle,
          vehicle_mass_kg: mass.trim() ? number(mass) : null,
          passengers: number(passengers, 1),
          luggage_kg: number(luggage),
          ac_on: acOn,
          segments: [{
            distance_km: number(distance),
            speed_kmh: number(speed),
            elevation_start_m: number(startElevation),
            elevation_end_m: number(endElevation),
            temperature_c: number(temperature, 25),
            road_type: road,
            stops_per_km: 0,
          }],
        }),
      });
      setPrediction(result);
    } catch (err) {
      setPredictionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function calculateReliability() {
    if (!selectedCharger) {
      setReliabilityError("No charger records are available to calculate a reliability estimate.");
      return;
    }
    setReliabilityError("");
    setReliabilityBusy(true);
    try {
      setReliability(await request(`/api/r2/reliability/${encodeURIComponent(selectedCharger)}?hour=12`));
    } catch (err) {
      setReliabilityError(err.message);
    } finally {
      setReliabilityBusy(false);
    }
  }

  async function validateDataset() {
    if (!csvText) {
      setValidationError("Choose the published telemetry CSV file first.");
      return;
    }
    setValidationError("");
    setValidationBusy(true);
    setValidation(null);
    try {
      setValidation(await request("/api/r2/validate-jac-csv", {
        method: "POST",
        body: JSON.stringify({ csv_text: csvText }),
      }));
    } catch (err) {
      setValidationError(err.message);
    } finally {
      setValidationBusy(false);
    }
  }

  const segment = prediction?.segments?.[0];
  const sensitivity = prediction?.sensitivity;

  return <section className="physics-workspace">
    <header className="physics-heading">
      <div>
        <span className="physics-eyebrow">SMART ENERGY ESTIMATE</span>
        <h1>Understand your trip energy</h1>
        <p>Enter a few trip details to estimate how much battery your journey may use. Technical calculations stay out of the way unless you choose to view them.</p>
      </div>
      <div className="physics-heading-icon" aria-hidden="true">⚡</div>
    </header>

    <div className="physics-layout">
      <section className="physics-card physics-input-card" aria-labelledby="trip-energy-title">
        <div className="physics-card-heading">
          <div><span className="physics-step">01</span><h2 id="trip-energy-title">Your trip details</h2></div>
          <span className="physics-muted">Required fields marked *</span>
        </div>
        <div className="physics-form-grid">
          <Field label="Electric vehicle *">
            <select value={vehicle} onChange={e => setVehicle(e.target.value)}>
              {(meta?.vehicles || []).map(v => <option key={v.id} value={v.id}>{v.n}</option>)}
            </select>
          </Field>
          <Field label="Trip distance *" hint="Distance for the segment you want to estimate.">
            <div className="physics-input-unit"><input type="number" min="0.1" max="500" step="0.1" value={distance} onChange={e => setDistance(e.target.value)} /><span>km</span></div>
          </Field>
          <Field label="Average speed *">
            <div className="physics-input-unit"><input type="number" min="2" max="200" step="1" value={speed} onChange={e => setSpeed(e.target.value)} /><span>km/h</span></div>
          </Field>
          <Field label="People travelling">
            <select value={passengers} onChange={e => setPassengers(e.target.value)}>
              {[1,2,3,4,5,6,7,8].map(n => <option key={n} value={n}>{n} {n === 1 ? "person" : "people"}</option>)}
            </select>
          </Field>
          <Field label="Luggage weight">
            <div className="physics-input-unit"><input type="number" min="0" max="500" value={luggage} onChange={e => setLuggage(e.target.value)} /><span>kg</span></div>
          </Field>
        </div>

        <div className="physics-toggle-row">
          <div><strong>Air conditioning</strong><small>Include the energy used to cool the cabin.</small></div>
          <button type="button" className={`physics-switch ${acOn ? "is-on" : ""}`} role="switch" aria-checked={acOn} onClick={() => setAcOn(v => !v)}>
            <span />{acOn ? "On" : "Off"}
          </button>
        </div>

        <details className="physics-advanced">
          <summary>Advanced trip conditions <span>Optional</span></summary>
          <p>Change these only if you know the route conditions. Otherwise, the default values are suitable for an estimate.</p>
          <div className="physics-form-grid">
            <Field label="Starting elevation"><div className="physics-input-unit"><input type="number" value={startElevation} onChange={e => setStartElevation(e.target.value)} /><span>m</span></div></Field>
            <Field label="Ending elevation"><div className="physics-input-unit"><input type="number" value={endElevation} onChange={e => setEndElevation(e.target.value)} /><span>m</span></div></Field>
            <Field label="Outside temperature"><div className="physics-input-unit"><input type="number" min="-20" max="60" value={temperature} onChange={e => setTemperature(e.target.value)} /><span>°C</span></div></Field>
            <Field label="Road condition"><select value={road} onChange={e => setRoad(e.target.value)}><option value="highway">Smooth highway</option><option value="urban">City roads</option><option value="rough">Rough road</option><option value="gravel">Gravel road</option></select></Field>
            <Field label="Vehicle mass override" hint="Leave blank to use the selected vehicle's saved specification."><div className="physics-input-unit"><input type="number" min="101" max="5000" placeholder={selectedVehicle?.mass ? `Default ${selectedVehicle.mass}` : "Automatic"} value={mass} onChange={e => setMass(e.target.value)} /><span>kg</span></div></Field>
          </div>
        </details>

        <button className="physics-primary-button" type="button" onClick={calculate} disabled={busy || !meta?.vehicles?.length || number(distance) <= 0 || number(speed) <= 1}>
          {busy ? <><span className="physics-spinner" /> Calculating estimate…</> : "Calculate energy estimate"}
          {!busy && <span aria-hidden="true">→</span>}
        </button>
        {predictionError && <div className="physics-error" role="alert">{predictionError}</div>}
      </section>

      <section className="physics-card physics-result-card" aria-live="polite">
        <div className="physics-card-heading">
          <div><span className="physics-step">02</span><h2>Your energy estimate</h2></div>
          {prediction && <span className="physics-status">Estimate ready</span>}
        </div>
        {!prediction ? <div className="physics-empty">
          <div className="physics-empty-icon">↗</div>
          <h3>Your result will appear here</h3>
          <p>Complete your trip details and calculate to see the estimated battery energy for this journey.</p>
        </div> : <>
          <div className="physics-total">
            <span>Estimated energy used</span>
            <div><strong>{fmt(prediction.predicted_energy_kwh, 2)}</strong><b>kWh</b></div>
            <small>For {fmt(prediction.total_distance_km, 1)} km · {fmt(prediction.mass_kg, 0)} kg total travelling mass</small>
          </div>
          <div className="physics-metrics-grid">
            <Metric label="Energy per 100 km" value={`${fmt(prediction.predicted_energy_kwh / Math.max(0.1, prediction.total_distance_km) * 100, 1)} kWh`} />
            <Metric label="Air conditioning" value={`${fmt(segment?.ac_kwh, 2)} kWh`} note={acOn ? "Included in estimate" : "Switched off"} />
          </div>
          <div className="physics-sensitivity">
            <h3>What changes your energy use?</h3>
            <div><span>AC switched off</span><strong>{fmt(sensitivity?.ac_off_kwh, 2)} kWh</strong></div>
            <div><span>AC switched on</span><strong>{fmt(sensitivity?.ac_on_kwh, 2)} kWh</strong></div>
            <div><span>One extra passenger</span><strong>{fmt(sensitivity?.one_extra_passenger_kwh, 2)} kWh</strong></div>
            <p>These are comparison estimates using the same trip conditions.</p>
          </div>
          <details className="physics-explain">
            <summary>How was this estimate calculated?</summary>
            <p>The estimate combines the energy needed to move the vehicle with the energy used by cabin cooling and other electrical systems.</p>
            <div className="physics-breakdown">
              <div><span>Tyre and road resistance</span><strong>{fmt(segment?.rolling_kwh, 3)} kWh</strong></div>
              <div><span>Air resistance</span><strong>{fmt(segment?.aerodynamic_drag_kwh, 3)} kWh</strong></div>
              <div><span>Elevation change</span><strong>{fmt(segment?.grade_kwh, 3)} kWh</strong></div>
              <div><span>Air conditioning</span><strong>{fmt(segment?.ac_kwh, 3)} kWh</strong></div>
              <div><span>Other electrical use</span><strong>{fmt((segment?.auxiliary_kwh || 0) + (segment?.stop_loss_kwh || 0), 3)} kWh</strong></div>
            </div>
            <details className="physics-technical">
              <summary>Show technical calculation criteria</summary>
              <p>The model uses a longitudinal road-load approach. It estimates rolling force from loaded vehicle mass and road resistance, aerodynamic force from air density, drag coefficient, frontal area and speed, and grade force from elevation change. Positive traction energy is adjusted for drivetrain efficiency; downhill energy is limited by regenerative-braking efficiency. Cabin cooling and auxiliary electrical loads are added over the segment travel time.</p>
              <div className="physics-formula-list">
                <code>F = F rolling + F aerodynamic + F grade</code>
                <code>E traction = F × distance ÷ drivetrain efficiency</code>
                <code>E total = E traction + E AC + E auxiliary + E stop loss</code>
              </div>
              <p className="physics-disclaimer">This is an engineering estimate, not a guaranteed range prediction. Actual use varies with driving style, wind, tyre pressure, traffic, battery condition and vehicle calibration.</p>
            </details>
          </details>
        </>}
      </section>
    </div>

    <section className="physics-secondary">
      <details className="physics-card physics-foldout">
        <summary><span><b>Charger reliability</b><small>Check the estimated likelihood that a charger will be working and available.</small></span><span className="physics-open-label">Open section +</span></summary>
        <div className="physics-foldout-content">
          {chargers.length ? <>
            <Field label="Choose a charging station"><select value={selectedCharger} onChange={e => { setSelectedCharger(e.target.value); setReliability(null); }}>{chargers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}</select></Field>
            <button className="physics-secondary-button" type="button" onClick={calculateReliability} disabled={reliabilityBusy}>{reliabilityBusy ? "Checking…" : "Check charger reliability"}</button>
            {reliabilityError && <div className="physics-error" role="alert">{reliabilityError}</div>}
          </> : <p className="physics-helper">Charger information is not available right now. Start the backend and try again.</p>}
          {reliability && <div className="physics-reliability-result">
            <div className="physics-score"><strong>{fmt(reliability.posterior?.score, 0)}</strong><span>/100 reliability score</span></div>
            <p>Estimated working probability: <b>{reliability.posterior?.p_work}</b> · Estimated free probability: <b>{reliability.posterior?.p_free}</b></p>
            <details className="physics-technical"><summary>Show how this score is calculated</summary>
              <p>The score starts with a network-level prior and updates as status history and user reports arrive. Newer reports have more influence than older reports.</p>
              <code>{reliability.formula}</code>
              <p>Prior values: α = {reliability.prior?.alpha}, β = {reliability.prior?.beta}. Weighted history records: {reliability.weighted_reports?.length || 0}.</p>
              {(reliability.weighted_reports || []).slice(-8).map((report, i) => <div className="physics-report-row" key={`${report.origin}-${i}`}><span>{report.status} · {report.origin}</span><b>Weight {fmt(report.weight, 2)}</b></div>)}
            </details>
          </div>}
        </div>
      </details>

      <details className="physics-card physics-foldout">
        <summary><span><b>Model validation</b><small>Compare the energy model against published electric-vehicle trip measurements.</small></span><span className="physics-open-label">Open section +</span></summary>
        <div className="physics-foldout-content">
          <p className="physics-helper">Upload the published JAC IEV40 telemetry CSV. The system calculates measured battery energy from the recorded voltage, current and elapsed time, then compares it with the physics model.</p>
          <Field label="Published telemetry CSV">
            <input type="file" accept=".csv,text/csv" onChange={event => {
              const file = event.target.files?.[0];
              if (!file) return;
              setCsvName(file.name);
              setCsvText("");
              setValidation(null);
              setValidationError("");
              const reader = new FileReader();
              reader.onload = () => {
                const text = String(reader.result || "");
                setCsvText(text);
                const header = (text.split(/\r?\n/, 1)[0] || "").replace(/^\uFEFF/, "").split(",").map(x => x.trim().replace(/^"|"$/g, "").toUpperCase());
                const required = ["AIR", "ALT", "COND", "CUR", "D", "H", "M", "MIN", "ODO", "SEC", "SPD", "VOL", "Y"];
                const missing = required.filter(name => !header.includes(name));
                if (missing.length) setValidationError(`This is not the raw telemetry dataset. Missing columns: ${missing.join(", ")}. Please select the downloaded dataset.csv, not the upload guide.`);
              };
              reader.onerror = () => setValidationError("The selected CSV file could not be read.");
              reader.readAsText(file);
            }} />
          </Field>
          {csvName && <p className="physics-file-name">Selected: {csvName}</p>}
          <button className="physics-secondary-button" type="button" onClick={validateDataset} disabled={!csvText || validationBusy || !!validationError}>{validationBusy ? "Validating published trips…" : "Run validation"}</button>
          {validationError && <div className="physics-error" role="alert">{validationError}</div>}
          {validation && <div className="physics-validation-result">
            <div className={`physics-validation-banner ${validation.validation_status === "PASS" ? "pass" : "fail"}`}>
              <strong>{validation.validation_status === "PASS" ? "Validation passed" : "Validation did not pass"}</strong>
              <span>{validation.trip_count} trips · average error {fmt(validation.mape_pct, 2)}%</span>
            </div>
            <div className="physics-table-scroll"><table className="physics-table"><thead><tr><th>Trip</th><th>Measured</th><th>Estimated</th><th>Error</th><th>Result</th></tr></thead><tbody>
              {(validation.rows || []).map(row => <tr key={row.trip_id}><td>{row.trip_id}</td><td>{fmt(row.measured_kwh, 2)} kWh</td><td>{fmt(row.predicted_kwh, 2)} kWh</td><td>{fmt(row.absolute_error_pct, 2)}%</td><td><span className={row.within_10_percent ? "physics-pass" : "physics-fail"}>{row.within_10_percent ? "Pass" : "Review"}</span></td></tr>)}
            </tbody></table></div>
            <details className="physics-technical"><summary>Show validation method and assumptions</summary>
              <p>{validation.method}</p>
              {validation.vehicle_assumptions && <p>Vehicle mass {validation.vehicle_assumptions.mass_kg} kg; drag coefficient {validation.vehicle_assumptions.cd}; frontal area {validation.vehicle_assumptions.frontal_area_m2} m²; calibration factor {validation.vehicle_assumptions.calibration_factor}.</p>}
              <p>Validation uses separate calibration and holdout runs. A PASS requires every holdout trip to have an absolute percentage error of 10% or less.</p>
            </details>
          </div>}
          <p className="physics-source">Dataset: <a href="https://github.com/mreis76/electric-vehicle-telemetry-dataset" target="_blank" rel="noreferrer">Published JAC IEV40 telemetry</a> · <a href="https://doi.org/10.5753/jisa.2024.3805" target="_blank" rel="noreferrer">Research paper (2024)</a>.</p>
        </div>
      </details>
    </section>
  </section>;
}
