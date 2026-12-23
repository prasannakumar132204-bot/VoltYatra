from fastapi.testclient import TestClient
from app.main import app


def test_r2_predict_returns_energy_for_default_trip():
    payload = {
        "vehicle_id": "nexon45", "vehicle_mass_kg": None, "passengers": 1,
        "luggage_kg": 0, "ac_on": True,
        "segments": [{"distance_km": 25, "speed_kmh": 70,
                      "elevation_start_m": 0, "elevation_end_m": 120,
                      "temperature_c": 32, "road_type": "highway", "stops_per_km": 0}],
    }
    with TestClient(app) as client:
        response = client.post("/api/r2/predict", json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["predicted_energy_kwh"] > 0
    assert body["total_distance_km"] == 25
    assert body["sensitivity"]["ac_on_kwh"] >= body["sensitivity"]["ac_off_kwh"]


def test_jac_csv_reports_missing_columns_as_400_not_500():
    csv_text = "a,b\n" + ("1,2\n" * 80)
    with TestClient(app) as client:
        response = client.post("/api/r2/validate-jac-csv", json={"csv_text": csv_text})
    assert response.status_code == 400
    assert "missing required columns" in response.json()["detail"]


def test_jac_csv_header_accepts_bom_spaces_and_case():
    header = "\ufeff id, cond, lat, lon, alt, ax, ay, az, gx, gy, gz, y, m, d, h, min, sec, ch, vol, cur, spd, odo, brk, acc, aut, eco, air"
    csv_text = header + "\n" + (",".join(["0"] * 27) + "\n") * 10
    with TestClient(app) as client:
        response = client.post("/api/r2/validate-jac-csv", json={"csv_text": csv_text})
    # Header passes; the placeholder rows contain no valid complete driver runs.
    assert response.status_code == 422
    assert "complete driver runs" in response.json()["detail"]
