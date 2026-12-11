import numpy as np
import json

for location in ["bwi", "dca"]:
    data = np.genfromtxt(location + "_data.csv", delimiter = ",", names = True, dtype = None, encoding = "utf-8")

    # Skip observations that failed NOAA's quality checks (non-empty Q_FLAG), the same rule make_daily_json.py uses.
    data = data[data["Q_FLAG"] == ""]

    # Snow depth keyed by date (SNWD is stored in mm, so /10 gives cm). Matching by date rather than by array
    # position matters because some days have a TMIN record but no SNWD record.
    snow_records = data[data["ELEMENT"] == "SNWD"]
    snow_by_date = {int(d): v / 10 for d, v in zip(snow_records["DATE"], snow_records["DATA_VALUE"])}

    years = np.array([])
    min_temps = np.array([])
    min_dates = np.array([])
    min_snow = np.array([])

    for year in range(1956, 2025):
        # Filter to only the TMIN records and the only records for one cold season.
        tmin_data = data[data["ELEMENT"] == "TMIN"]
        start_date = (year - 1) * 10000 + 1201
        end_date = year * 10000 + 331
        tmin_data = tmin_data[tmin_data["DATE"] >= start_date]
        tmin_data = tmin_data[tmin_data["DATE"] <= end_date]
        
        years = np.append(years, year)
        
        # Find which daily record has the extreme minimum temperature for the season and append the minimum temperature and date to the corresponding arrays.
        i = np.argmin(tmin_data["DATA_VALUE"])
        min_temps = np.append(min_temps, tmin_data[i]["DATA_VALUE"] / 10)
        date_unformatted = str(tmin_data[i]["DATE"])
        min_dates = np.append(min_dates, date_unformatted[0 : 4] + "-" + date_unformatted[4 : 6] + "-" + date_unformatted[6 : 8])
        
        # Append the snow depth on the same date as the coldest night (NaN if there is no valid snow record that day).
        min_snow = np.append(min_snow, snow_by_date.get(int(tmin_data[i]["DATE"]), np.nan))
        
    output = {
        "station_name": location,
        "winters": [
            {
                "winter_year": int(y),
                "min_tmin": round(float(t), 1),
                "min_date": d,
                "snow_depth_on_min_cm": None if np.isnan(s) else round(float(s), 1)
            }
            for y, t, d, s in zip(years, min_temps, min_dates, min_snow)
        ],
    }

    with open(location + "_annual.json", "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)
