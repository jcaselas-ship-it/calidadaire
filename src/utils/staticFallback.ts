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

// ---------- Fuentes ADS-B compatibles con ADSBexchange v2 (sin clave) ----------
// Se prueban en orden; la primera que responda se usa a partir de entonces.
const ADSB_SOURCES: Array<{ name: string; url: (lat: number, lon: number, nm: number) => string }> = [
  { name: 'adsb.fi', url: (la, lo, nm) => `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${nm}` },
  { name: 'adsb.lol', url: (la, lo, nm) => `https://api.adsb.lol/v2/lat/${la}/lon/${lo}/dist/${nm}` },
];
const CORRIDOR_POINT: Record<CorridorMode, { lat: number; lon: number; nm: number }> = {
  galicia: { lat: 43.3623, lon: -8.4115, nm: 200 },
  iberia: { lat: 40.4168, lon: -3.7038, nm: 250 },
  europe: { lat: 44.5, lon: -1.5, nm: 250 },
};
const COMMERCIAL_PREFIXES = new Set([
  'IBE', 'IBS', 'ANE', 'VLG', 'AEA', 'RYR', 'RUK', 'EZY', 'EJU', 'EZS', 'BAW', 'AFR', 'DLH', 'KLM',
  'TAP', 'PGA', 'SWR', 'AUA', 'BEL', 'EIN', 'SAS', 'FIN', 'ITY', 'EWG', 'EXS', 'TOM', 'VKG', 'TVF',
  'NOZ', 'NSZ', 'VOE', 'WZZ', 'WMT', 'UAL', 'DAL', 'AAL', 'ACA', 'AMX', 'AVA', 'LAN', 'TAM', 'ARG',
  'QTR', 'UAE', 'ETD', 'THY', 'RAM', 'RJA', 'MSR', 'SIA', 'CPA', 'ANA', 'JAL', 'KAL', 'FDX', 'UPS',
  'BCS', 'DHL', 'GEC', 'SWT', 'EVE', 'WFL', 'PLM', 'UXI', 'IBB', 'JTD', 'TUI', 'CFG', 'OCN',
]);
function isLikelyCommercial(callsign: string, category: string | null): boolean {
  if (!callsign || callsign.length < 4) return false;
  if (COMMERCIAL_PREFIXES.has(callsign.slice(0, 3))) return true;
  if (/^[A-Z]{3}\d{1,4}[A-Z]{0,2}$/.test(callsign)) {
    return category === 'A2' || category === 'A3' || category === 'A4' || category === 'A5';
  }
  return false;
}
interface RawAc {
  hex?: string; flight?: string; r?: string; t?: string; category?: string; lat?: number; lon?: number;
  alt_baro?: number | 'ground'; alt_geom?: number; gs?: number; track?: number; baro_rate?: number;
  geom_rate?: number; squawk?: string; seen_pos?: number;
}
let workingSource = -1; // índice de la fuente que funcionó la última vez

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAdsbFlights(corridor: CorridorMode): Promise<{ timestamp: number; source: string; flights: LiveFlight[] } | null> {
  const pt = CORRIDOR_POINT[corridor] || CORRIDOR_POINT.galicia;
  const order = ADSB_SOURCES.map((_, i) => i);
  if (workingSource >= 0) order.unshift(...order.splice(workingSource, 1));
  for (const i of order) {
    const src = ADSB_SOURCES[i];
    try {
      const res = await fetchWithTimeout(src.url(pt.lat, pt.lon, pt.nm), 8000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { ac?: RawAc[]; aircraft?: RawAc[]; now?: number };
      // adsb.fi llama a la lista "aircraft"; adsb.lol, "ac"
      const lista = Array.isArray(data.ac) ? data.ac : data.aircraft;
      if (!Array.isArray(lista)) throw new Error('sin datos');
      workingSource = i;
      const now = Date.now();
      const flights: LiveFlight[] = [];
      for (const ac of lista) {
        const callsign = (ac.flight || '').trim().toUpperCase();
        if (!callsign || typeof ac.lat !== 'number' || typeof ac.lon !== 'number') continue;
        if (ac.alt_baro === 'ground') continue;
        const altFt = typeof ac.alt_baro === 'number' ? ac.alt_baro : typeof ac.alt_geom === 'number' ? ac.alt_geom : 0;
        const gsKt = typeof ac.gs === 'number' ? ac.gs : 0;
        if (altFt < 300 || gsKt < 80) continue;
        const category = ac.category ?? null;
        if (!isLikelyCommercial(callsign, category)) continue;
        const altMeters = Math.round(altFt * 0.3048);
        const speedKmh = Math.round(gsKt * 1.852);
        const hex = ac.hex || callsign;
        flights.push({
          hex, callsign, registration: ac.r ?? null, typeCode: ac.t ?? null, category,
          lat: ac.lat, lon: ac.lon, altBaroFt: Math.round(altFt), altMeters,
          groundSpeedKt: Math.round(gsKt), speedKmh,
          trackDeg: typeof ac.track === 'number' ? Math.round(ac.track * 10) / 10 : 0,
          vertRateFpm: typeof ac.baro_rate === 'number' ? ac.baro_rate : typeof ac.geom_rate === 'number' ? ac.geom_rate : 0,
          squawk: ac.squawk ?? null,
          seenSec: typeof ac.seen_pos === 'number' ? Math.round(ac.seen_pos) : 0,
          history: [{ t: now, lat: ac.lat, lon: ac.lon, altMeters, speedKmh }],
        });
      }
      flights.sort((a, b) => haversineKm(a.lat, a.lon, 43.3623, -8.4115) - haversineKm(b.lat, b.lon, 43.3623, -8.4115));
      const dataMs = typeof data.now === 'number' ? (data.now > 1e12 ? data.now : data.now * 1000) : now;
      return { timestamp: Math.min(dataMs, now), source: src.name, flights: flights.slice(0, 60) };
    } catch (err) {
      console.warn(`Misión vuelo: ${src.name} no disponible`, err);
      if (workingSource === i) workingSource = -1;
    }
  }
  return null;
}

/** Primero las fuentes ADS-B (cada 20 s); si ninguna responde, OpenSky (como mucho cada 60 s). */
let lastOpenSky: { at: number; corridor: CorridorMode; data: { timestamp: number; source: string; flights: LiveFlight[] } } | null = null;
export async function fetchStaticFlights(corridor: CorridorMode): Promise<{ timestamp: number; source: string; flights: LiveFlight[] }> {
  const adsb = await fetchAdsbFlights(corridor);
  if (adsb) return adsb;
  if (lastOpenSky && lastOpenSky.corridor === corridor && Date.now() - lastOpenSky.at < 60000) return lastOpenSky.data;
  const data = await fetchStaticFlightsFallback(corridor);
  lastOpenSky = { at: Date.now(), corridor, data };
  return data;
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
