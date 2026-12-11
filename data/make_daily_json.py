import csv
import json

STATIONS = [
    ("bwi_data.csv", "bwi_daily.json", "USW00093721", "BWI"),
    ("dca_data.csv", "dca_daily.json", "USW00013743", "DCA"),
]

def build_daily_json(csv_path, out_path, station_id, code):
    tmin_by_date = {}
    snwd_by_date = {}

    with open(csv_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Skip quality-flagged observations (catches anomalies like 1957-01-18)
            if row["Q_FLAG"].strip():
                continue

            date_str = row["DATE"]
            year = int(date_str[:4])
            month = int(date_str[4:6]) if len(date_str) == 8 else int(date_str[5:7])

            # Keep Dec–Mar only; shift December into the following winter_year
            if month not in (12, 1, 2, 3):
                continue
            winter_year = year + 1 if month == 12 else year
            if winter_year < 1956 or winter_year > 2024:
                continue

            elem = row["ELEMENT"]
            val = float(row["DATA_VALUE"])
            if elem == "TMIN":
                tmin_by_date[date_str] = (winter_year, round(val / 10.0, 1))
            elif elem == "SNWD":
                snwd_by_date[date_str] = round(val / 10.0, 1)  # mm -> cm

    days = []
    for date_str in sorted(tmin_by_date.keys()):
        winter_year, tmin_c = tmin_by_date[date_str]
        snwd_cm = snwd_by_date.get(date_str, None)
        days.append([winter_year, tmin_c, snwd_cm])

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(
            {"station_id": station_id, "station_code": code, "days": days},
            f,
            separators=(",", ":"),
        )
    print(f"Wrote {len(days)} daily winter records to {out_path}")

for args in STATIONS:
    build_daily_json(*args)