"""Descarga una vez por hora todos los datos de la página y los guarda en datos.json.

Así la página no hace consultas a Open-Meteo por cada alumno (en un aula todos comparten conexión
y se podría llegar al límite gratuito). Lo ejecuta el workflow de publicación; no se guarda en el repo.
Las ciudades y variables tienen que coincidir con las de index.html.
"""
import json, urllib.parse, urllib.request, time

CIUDADES = [(43.3623, -8.4115), (42.8782, -8.5448), (42.2406, -8.7207), (42.3358, -7.8639),
            (43.0097, -7.556), (42.431, -8.6444), (43.4832, -8.2369)]
MUNDO = [(40.4168, -3.7038), (41.3874, 2.1686), (38.7223, -9.1393), (48.8566, 2.3522), (51.5072, -0.1276),
         (41.9028, 12.4964), (40.7128, -74.006), (19.4326, -99.1332), (30.0444, 31.2357), (28.6139, 77.209),
         (39.9042, 116.4074), (35.6762, 139.6503)]
CONT = ["pm2_5", "pm10", "nitrogen_dioxide", "ozone", "sulphur_dioxide", "dust"]
SUB = ["european_aqi_pm2_5", "european_aqi_pm10", "european_aqi_nitrogen_dioxide", "european_aqi_ozone",
       "european_aqi_sulphur_dioxide"]
POLEN = ["alder_pollen", "birch_pollen", "grass_pollen", "olive_pollen", "mugwort_pollen", "ragweed_pollen"]


def url(base, lugares, **p):
    p["latitude"] = ",".join(str(a) for a, _ in lugares)
    p["longitude"] = ",".join(str(b) for _, b in lugares)
    return base + "?" + urllib.parse.urlencode(p, safe=",")


def leer(u, intentos=3):
    for i in range(intentos):
        try:
            req = urllib.request.Request(u, headers={"User-Agent": "calidadaire (GitHub Actions)"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            return d if isinstance(d, list) else [d]
        except Exception as e:
            print(f"Intento {i + 1} fallido: {e}")
            time.sleep(10 * (i + 1))
    return None


AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"
aire = leer(url(AQ, CIUDADES, timezone="Europe/Madrid", past_days=7, forecast_days=3,
                current=",".join(["european_aqi"] + CONT + SUB),
                hourly=",".join(["european_aqi", "uv_index", "dust"] + POLEN)))
meteo = leer(url("https://api.open-meteo.com/v1/forecast", CIUDADES, timezone="Europe/Madrid", past_days=7,
                 forecast_days=3, wind_speed_unit="kmh", current="wind_speed_10m,wind_direction_10m,precipitation",
                 hourly="wind_speed_10m,precipitation"))
mundo = leer(url(AQ, MUNDO, current="european_aqi"))
if not aire:
    raise SystemExit("Sin datos de calidad del aire: la página los pedirá directamente")
with open("datos.json", "w", encoding="utf-8") as f:
    json.dump({"t": int(time.time() * 1000), "aire": aire, "meteo": meteo, "mundo": mundo}, f, separators=(",", ":"))
print("datos.json guardado")
