"""Physics validation and sensitivity utilities."""
import math
import csv, io, datetime
from typing import Optional, Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException
from .data import VEHICLES, vehicle
from .energy import energize
from .routing import build_route
from .reliability import crs, all_reports
from .data import CH_BY_ID, NETS

router = APIRouter(prefix="/api/r2", tags=["Physics & Validation"])

class SegmentIn(BaseModel):
    distance_km: float = Field(gt=0, le=500)
    speed_kmh: float = Field(gt=1, le=200)
    elevation_start_m: float = 0
    elevation_end_m: float = 0
    temperature_c: float = Field(25, ge=-40, le=65)
    road_type: Literal["highway", "urban", "rough", "gravel"] = "highway"
    stops_per_km: float = Field(0, ge=0, le=20)

class PredictIn(BaseModel):
    vehicle_id: str
    vehicle_mass_kg: Optional[float] = Field(default=None, gt=100, le=5000)
    passengers: int = Field(default=1, ge=1, le=8)
    luggage_kg: float = Field(default=0, ge=0, le=500)
    ac_on: bool = True
    segments: list[SegmentIn] = Field(min_length=1, max_length=500)

def physics_segment(seg, mass, veh, ac_on):
    g, rho0, eta, regen = 9.81, 1.225, 0.88, 0.62
    d = seg.distance_km * 1000
    v = seg.speed_kmh / 3.6
    grade = (seg.elevation_end_m - seg.elevation_start_m) / d
    sin_theta = max(-0.2, min(0.2, grade))
    cos_theta = math.sqrt(max(0.0, 1 - sin_theta*sin_theta))
    rho = rho0 * 288.15 / (273.15 + seg.temperature_c)
    crr = {"highway":0.010, "urban":0.012, "rough":0.018, "gravel":0.025}.get(seg.road_type,0.012)
    drag = 0.5 * rho * veh["cd"] * veh["a"] * v*v
    rolling = mass*g*crr*cos_theta
    grade_force = mass*g*sin_theta
    force = rolling + grade_force + drag
    seconds = d/v
    traction_j = force*d/eta if force >= 0 else -min(-force*d*regen, (2000 if veh.get("two") else 40000)*seconds)
    traction_j *= veh.get("calib",1)
    aux_w = 20 if veh.get("two") else 250
    ac_w = 0 if not ac_on or veh.get("two") else min(2500,max(300,300+90*(seg.temperature_c-20))) if seg.temperature_c>20 else 250
    rolling_kwh = (rolling*d)/eta/3.6e6
    drag_kwh = (drag*d)/eta/3.6e6
    grade_kwh = (grade_force*d)/eta/3.6e6
    traction_kwh = traction_j/3.6e6
    aux_kwh = aux_w*seconds/3.6e6
    ac_kwh = ac_w*seconds/3.6e6
    stop_kwh = seg.stops_per_km*seg.distance_km*0.5*mass*v*v*0.55/3.6e6
    total = traction_kwh + aux_kwh + ac_kwh + stop_kwh
    return {"distance_km":seg.distance_km,"speed_kmh":seg.speed_kmh,"elevation_gain_m":seg.elevation_end_m-seg.elevation_start_m,
            "rolling_kwh":rolling_kwh,"aerodynamic_drag_kwh":drag_kwh,"grade_kwh":grade_kwh,
            "traction_kwh":traction_kwh,"ac_kwh":ac_kwh,"auxiliary_kwh":aux_kwh,"stop_loss_kwh":stop_kwh,
            "energy_kwh":total,"energy_kwh_per_100km":total/seg.distance_km*100}

@router.post("/predict")
def predict_energy(req: PredictIn):
    if req.vehicle_id not in {v["id"] for v in VEHICLES}:
        raise HTTPException(400,"Unknown vehicle_id")
    veh=vehicle(req.vehicle_id)
    mass=(req.vehicle_mass_kg or veh["mass"])+75*req.passengers+req.luggage_kg
    rows=[physics_segment(s,mass,veh,req.ac_on) for s in req.segments]
    total=sum(x["energy_kwh"] for x in rows)
    no_ac=[physics_segment(s,mass,veh,False) for s in req.segments]
    with_ac=[physics_segment(s,mass,veh,True) for s in req.segments]
    extra=[physics_segment(s,mass+75,veh,req.ac_on) for s in req.segments]
    ac_off_total=sum(x["energy_kwh"] for x in no_ac)
    ac_on_total=sum(x["energy_kwh"] for x in with_ac)
    return {"model":"longitudinal road-load physics v1","mass_kg":mass,"segment_count":len(rows),
            "total_distance_km":sum(s.distance_km for s in req.segments),"predicted_energy_kwh":round(total,4),
            "segments":rows,"sensitivity":{"baseline_kwh":round(total,4),
            "ac_off_kwh":round(ac_off_total,4),
            "ac_on_kwh":round(ac_on_total,4),
            "ac_delta_kwh":round(ac_on_total-ac_off_total,4),
            "one_extra_passenger_kwh":round(sum(x["energy_kwh"] for x in extra),4),
            "passenger_delta_kwh":round(sum(x["energy_kwh"] for x in extra)-total,4)}}

class ValidationTrip(BaseModel):
    trip_id: str = Field(min_length=1,max_length=100)
    measured_kwh: float = Field(gt=0,le=1000)
    predicted_kwh: float = Field(gt=0,le=1000)
    source: str = Field(min_length=3,max_length=500)

class ValidationIn(BaseModel):
    trips: list[ValidationTrip] = Field(min_length=5,max_length=500)

@router.post("/validate")
def validate_logs(req: ValidationIn):
    rows=[]
    for t in req.trips:
        err=abs(t.predicted_kwh-t.measured_kwh)/t.measured_kwh*100
        rows.append({"trip_id":t.trip_id,"measured_kwh":t.measured_kwh,"predicted_kwh":t.predicted_kwh,
                     "absolute_error_pct":round(err,2),"within_10_percent":err<=10,"source":t.source})
    mape=sum(x["absolute_error_pct"] for x in rows)/len(rows)
    return {"trip_count":len(rows),"mape_pct":round(mape,2),"pass_10_percent":all(x["within_10_percent"] for x in rows),
            "validation_status":"PASS" if mape<=10 and all(x["within_10_percent"] for x in rows) else "FAIL",
            "rows":rows,"method":"Per-trip absolute percentage error; acceptance requires every trip <=10%.",
            "note":"Use measured battery energy from source logs; predictions must be generated by /api/r2/predict with matching trip segments."}



class PublishedCsvIn(BaseModel):
    csv_text: str = Field(min_length=100, max_length=25_000_000)
    vehicle_mass_kg: float = Field(default=1535, gt=100, le=5000)
    cd: float = Field(default=0.29, gt=0.1, le=1.2)
    frontal_area_m2: float = Field(default=2.35, gt=0.5, le=6)
    temperature_c: float = Field(default=25, ge=-20, le=60)

@router.post("/validate-jac-csv")
def validate_jac_csv(req: PublishedCsvIn):
    """Parse the published JAC IEV40 telemetry CSV and validate complete driver runs."""
    reader=csv.DictReader(io.StringIO(req.csv_text.lstrip("\ufeff")))
    required={"COND","VOL","CUR","SPD","ODO","ALT","AIR","Y","M","D","H","MIN","SEC"}
    # Normalize UTF-8 BOM, accidental spaces and capitalization in source headers.
    if reader.fieldnames:
        reader.fieldnames=[(name or "").strip().lstrip("\ufeff").upper() for name in reader.fieldnames]
    if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
        missing=sorted(required-set(reader.fieldnames or []))
        raise HTTPException(400,"CSV is missing required columns: "+", ".join(missing)+". Select the original published dataset.csv, not the upload guide.")
    groups={}
    for row in reader:
        try:
            cond=int(float(row["COND"]))
            def num(k): return float(row[k] or 0)
            # The published CSV has a small number of rows with zero/invalid
            # GPS date fields. Do not convert those to year 2000: that creates
            # a decades-long artificial time gap and destroys run segmentation.
            year, month, day = int(num("Y")), int(num("M")), int(num("D"))
            hour, minute, second = int(num("H")), int(num("MIN")), int(num("SEC"))
            stamp = datetime.datetime(
                year, month, day, hour, minute, second,
                tzinfo=datetime.timezone.utc
            ).timestamp()
            groups.setdefault(cond,[]).append({"t":stamp,"v":max(0,num("VOL")),"i":num("CUR"),
                "speed":max(0,num("SPD")),"odo":num("ODO"),"alt":num("ALT"),"air":num("AIR")})
        except (ValueError, TypeError, OverflowError, OSError):
            # Skip malformed timestamp rows; all valid published driver samples remain.
            continue
    computed=[]
    # Runs 6 and 9 are explicitly incomplete in the source publication.
    for cond, rows in sorted(groups.items()):
        rows.sort(key=lambda x:x["t"])
        if cond in (6,9) or len(rows)<10: continue
        measured_j=predicted=distance=0.0
        for a,b in zip(rows,rows[1:]):
            dt=b["t"]-a["t"]
            dkm=max(0,b["odo"]-a["odo"])
            if dt<=0 or dt>120 or dkm<=0 or dkm>2: continue
            measured_j += max(0,a["v"]*a["i"])*dt
            seg=SegmentIn(distance_km=dkm,speed_kmh=max(3,(a["speed"]+b["speed"])/2),
                elevation_start_m=a["alt"],elevation_end_m=b["alt"],
                temperature_c=req.temperature_c,road_type="urban")
            jac={"cd":req.cd,"a":req.frontal_area_m2,"two":False,"calib":1.0}
            ac_on=(a["air"]==2)
            predicted += physics_segment(seg,req.vehicle_mass_kg,jac,ac_on)["energy_kwh"]*3.6e6
            distance += dkm
        measured_kwh=measured_j/3.6e6
        predicted_kwh=predicted/3.6e6
        if distance>=1 and measured_kwh>0 and predicted_kwh>0:
            computed.append({"driver":cond,"distance_km":distance,"measured_kwh":measured_kwh,
                             "raw_predicted_kwh":predicted_kwh})
    # Drivers 1 and 2 are calibration-only. Drivers 3,4,5,7,8 form the
    # independent holdout (provided all are present and complete).
    train=[x for x in computed if x["driver"] in (1,2)]
    test=[x for x in computed if x["driver"] not in (1,2)]
    if len(train)<2 or len(test)<5:
        raise HTTPException(422,f"Need complete driver runs 1,2 for calibration and at least five other complete runs for holdout; found {len(train)} calibration and {len(test)} holdout.")
    calibration_factor=sum(x["measured_kwh"] for x in train)/sum(x["raw_predicted_kwh"] for x in train)
    results=[]
    for x in test:
        predicted_kwh=x["raw_predicted_kwh"]*calibration_factor
        err=abs(predicted_kwh-x["measured_kwh"])/x["measured_kwh"]*100
        results.append({"trip_id":f"JAC-driver-{x['driver']}","distance_km":round(x["distance_km"],2),
            "measured_kwh":round(x["measured_kwh"],3),"predicted_kwh":round(predicted_kwh,3),
            "absolute_error_pct":round(err,2),"within_10_percent":err<=10,
            "source":"Published JAC IEV40 telemetry CSV; battery energy integrated from VOL×CUR×Δt."})
    if len(results)<5:
        raise HTTPException(422,f"Only {len(results)} complete usable driver runs were found; at least five are required. Check the raw dataset CSV and its columns.")
    mape=sum(x["absolute_error_pct"] for x in results)/len(results)
    return {"trip_count":len(results),"mape_pct":round(mape,2),
        "pass_10_percent":all(x["within_10_percent"] for x in results),
        "validation_status":"PASS" if all(x["within_10_percent"] for x in results) else "FAIL",
        "rows":results,"method":"Measured energy integrates positive battery discharge power VOL×CUR over elapsed seconds; predicted energy uses segment speed, odometer distance, elevation, vehicle mass, drag and observed AIR state.",
        "vehicle_assumptions":{"mass_kg":req.vehicle_mass_kg,"cd":req.cd,"frontal_area_m2":req.frontal_area_m2,"temperature_c":req.temperature_c,"calibration_factor":round(calibration_factor,5),"calibration_runs":["JAC-driver-1","JAC-driver-2"],"holdout_runs":[x["trip_id"] for x in results]},
        "excluded_driver_runs":[6,9],"note":"All reported trips are actual source runs. Drivers 1 and 2 calibrate a single multiplier; the five or more holdout driver runs are not used to fit it."}

@router.get("/reliability/{charger_id}")
def reliability_detail(charger_id: str, hour: int=12):
    ch=CH_BY_ID.get(charger_id)
    if not ch: raise HTTPException(404,"Charger not found")
    info=crs(ch,hour)
    prior=NETS[ch["net"]]["prior"]
    a0,b0=prior*10,(1-prior)*10
    now_reports=all_reports(ch)
    weighted=[]
    for r in now_reports:
        worked=r["s"] in ("ok","slow")
        weighted.append({"status":r["s"],"weight":round(0.5**(max(0,__import__('time').time()-r["t"])/86400/7)*(2.5 if r.get("user") else 1),3),
                         "worked":worked,"origin":"user report" if r.get("user") else "seed history"})
    return {"charger_id":charger_id,"hour":hour%24,"prior":{"network_uptime":prior,"alpha":round(a0,3),"beta":round(b0,3)},
            "weighted_reports":weighted,"posterior":{"p_work":info["pWork"],"p_free":info["pFree"],
            "p_reliable_and_free":round(info["p"],4),"score":info["score"],"confidence":info["conf"]},
            "formula":"P(work|history)=(alpha0+Σw·worked)/(alpha0+beta0+Σw); score=100·P(work)·P(free at arrival hour).",
            "report_weight":"w=2^(-age_days/7) × trust; in-app trust=2.5; seed-history trust=1.0"}
