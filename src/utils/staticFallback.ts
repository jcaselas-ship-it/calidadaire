import type {
  AirportRunwayStatus,
  CorridorMode,
  LiveFlight,
} from '../types/flight';
import { haversineKm } from './flightMath';

const CORRIDOR_BOXES: Record<
  CorridorMode,
  { lamin: number; lomin: number; lamax: number; lomax: number }
> = {
  // Menos de 25 grados cuadrados: cada consulta gasta 1 crédito de OpenSky en vez de 2
  galicia: { lamin: 41.3, lomin: -11.0, lamax: 45.0, lomax: -4.6 },
  iberia: { lamin: 35.5, lomin: -12.5, lamax: 45.5, lomax: 4.5 },
  europe: { lamin: 36.0, lomin: -13.0, lamax: 52.5, lomax: 8.0 },
};

const GALICIAN_AIRPORTS: Array<{
  iata: 'LCG' | 'SCQ' | 'VGO';
  icao: 'LECO' | 'LEST' | 'LEVX';
  name: string;
  city: string;
  lat: number;
  lon: number;
  runways: [string, string];
  runwayHeadings: [number, number];
}> = [
  {
    iata: 'LCG',
    icao: 'LECO',
    name: 'Alvedro',
    city: 'A Coruña',
    lat: 43.3021,
    lon: -8.3773,
    runways: ['03', '21'],
    runwayHeadings: [33, 213],
  },
  {
    iata: 'SCQ',
    icao: 'LEST',
    name: 'Rosalía de Castro (Lavacolla)',
    city: 'Santiago de Compostela',
    lat: 42.8963,
    lon: -8.4151,
    runways: ['17', '35'],
    runwayHeadings: [171, 351],
  },
  {
    iata: 'VGO',
    icao: 'LEVX',
    name: 'Peinador',
    city: 'Vigo',
    lat: 42.2318,
    lon: -8.6268,
    runways: ['01', '19'],
    runwayHeadings: [15, 195],
  },
];

function pickActiveRunway(
  runways: [string, string],
  headings: [number, number],
  windDirDeg: number | null
): string {
  if (windDirDeg === null || Number.isNaN(windDirDeg)) return runways[1];
  const diff0 = Math.abs((((windDirDeg - headings[0]) + 540) % 360) - 180);
  const diff1 = Math.abs((((windDirDeg - headings[1]) + 540) % 360) - 180);
  return diff0 <= diff1 ? runways[0] : runways[1];
}

export async function fetchStaticAirportsFallback(): Promise<AirportRunwayStatus[]> {
  const res = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=43.3021,42.8963,42.2318&longitude=-8.3773,-8.4151,-8.6268&current=temperature_2m,wind_speed_10m,wind_direction_10m&wind_speed_unit=kn'
  );
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const data = (await res.json()) as Array<{
    current?: {
      temperature_2m?: number;
      wind_speed_10m?: number;
      wind_direction_10m?: number;
    };
  }>;

  const now = Date.now();
  return GALICIAN_AIRPORTS.map((ap, idx) => {
    const cur = Array.isArray(data) ? data[idx]?.current : undefined;
    const windDirDeg =
      typeof cur?.wind_direction_10m === 'number' ? Math.round(cur.wind_direction_10m) : null;
    const windSpeedKt =
      typeof cur?.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null;
    const tempC =
      typeof cur?.temperature_2m === 'number' ? Math.round(cur.temperature_2m * 10) / 10 : null;
    return {
      ...ap,
      activeRunway: pickActiveRunway(ap.runways, ap.runwayHeadings, windDirDeg),
      windDirDeg,
      windSpeedKt,
      tempC,
      visibility: null,
      flightCategory: null,
      rawMetar: null,
      updatedAt: now,
    };
  });
}

export async function fetchStaticRouteFallback(callsign: string): Promise<{
  airline: string | null;
  flightIata: string | null;
  origin: LiveFlight['origin'];
  destination: LiveFlight['destination'];
} | null> {
  const clean = callsign.trim().toUpperCase();
  if (!/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(clean)) return null;
  const res = await fetch(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(clean)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    response?: {
      flightroute?: {
        callsign_iata?: string;
        airline?: { name?: string };
        origin?: {
          iata_code?: string;
          icao_code?: string;
          name?: string;
          municipality?: string;
          country_name?: string;
          latitude?: number;
          longitude?: number;
        };
        destination?: {
          iata_code?: string;
          icao_code?: string;
          name?: string;
          municipality?: string;
          country_name?: string;
          latitude?: number;
          longitude?: number;
        };
      };
    };
  };
  const fr = data?.response?.flightroute;
  if (!fr) return null;
  return {
    airline: fr.airline?.name ?? null,
    flightIata: fr.callsign_iata ?? null,
    origin:
      fr.origin && typeof fr.origin.latitude === 'number' && typeof fr.origin.longitude === 'number'
        ? {
            iata: fr.origin.iata_code || fr.origin.icao_code || '---',
            icao: fr.origin.icao_code || '',
            name: fr.origin.name || '',
            city: fr.origin.municipality || fr.origin.name || '',
            country: fr.origin.country_name || '',
            lat: fr.origin.latitude,
            lon: fr.origin.longitude,
          }
        : null,
    destination:
      fr.destination &&
      typeof fr.destination.latitude === 'number' &&
      typeof fr.destination.longitude === 'number'
        ? {
            iata: fr.destination.iata_code || fr.destination.icao_code || '---',
            icao: fr.destination.icao_code || '',
            name: fr.destination.name || '',
            city: fr.destination.municipality || fr.destination.name || '',
            country: fr.destination.country_name || '',
            lat: fr.destination.latitude,
            lon: fr.destination.longitude,
          }
        : null,
  };
}

/** OpenSky ha agotado el cupo diario de esta conexión; retryMs = cuánto esperar. */
export class RateLimitError extends Error {
  constructor(public retryMs: number) {
    super('OpenSky rate limit');
  }
}

export async function fetchStaticFlightsFallback(
  corridor: CorridorMode
): Promise<{ timestamp: number; source: string; flights: LiveFlight[] }> {
  const box = CORRIDOR_BOXES[corridor] || CORRIDOR_BOXES.galicia;
  const url = `https://opensky-network.org/api/states/all?lamin=${box.lamin}&lomin=${box.lomin}&lamax=${box.lamax}&lomax=${box.lomax}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let res: Response;
  try {
    res = await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429) {
    const espera = Number(res.headers.get('X-Rate-Limit-Retry-After-Seconds'));
    throw new RateLimitError(Number.isFinite(espera) && espera > 0 ? espera * 1000 : 30 * 60 * 1000);
  }
  if (!res.ok) throw new Error(`OpenSky HTTP ${res.status}`);
  const data = (await res.json()) as {
    time?: number;
    states?: Array<Array<string | number | boolean | null>>;
  };

  const now = Date.now();
  const flights: LiveFlight[] = [];
  for (const s of data.states || []) {
    const hex = String(s[0] || '');
    const callsign = String(s[1] || '').trim().toUpperCase();
    const lon = typeof s[5] === 'number' ? s[5] : null;
    const lat = typeof s[6] === 'number' ? s[6] : null;
    const onGround = Boolean(s[8]);
    const altM = typeof s[7] === 'number' ? s[7] : typeof s[13] === 'number' ? s[13] : 0;
    const velMs = typeof s[9] === 'number' ? s[9] : 0;
    const trackDeg = typeof s[10] === 'number' ? s[10] : 0;
    const vertMs = typeof s[11] === 'number' ? s[11] : 0;
    const squawk = s[14] ? String(s[14]) : null;

    if (!hex || !callsign || lat === null || lon === null || onGround) continue;
    if (altM < 150 || velMs < 40) continue;
    if (!/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(callsign)) continue;

    const speedKmh = Math.round(velMs * 3.6);
    flights.push({
      hex,
      callsign,
      registration: null,
      typeCode: null,
      category: null,
      lat,
      lon,
      altBaroFt: Math.round(altM / 0.3048),
      altMeters: Math.round(altM),
      groundSpeedKt: Math.round(speedKmh / 1.852),
      speedKmh,
      trackDeg: Math.round(trackDeg * 10) / 10,
      vertRateFpm: Math.round((vertMs / 0.3048) * 60),
      squawk,
      seenSec: 0,
      history: [
        {
          t: now,
          lat,
          lon,
          altMeters: Math.round(altM),
          speedKmh,
        },
      ],
    });
  }

  flights.sort(
    (a, b) =>
      haversineKm(a.lat, a.lon, 43.3623, -8.4115) - haversineKm(b.lat, b.lon, 43.3623, -8.4115)
  );
  // Hora real de los datos (OpenSky los da con hasta 10 s de retraso)
  const dataMs = typeof data.time === 'number' ? data.time * 1000 : now;
  return {
    timestamp: Math.min(dataMs, now),
    source: 'OpenSky Network',
    flights: flights.slice(0, 50),
  };
}
