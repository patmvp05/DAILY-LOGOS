// ── Where the weather is for ────────────────────────────────────────────────
// Saved once, with NO expiry. An iPhone home-screen app forgets a location grant
// every time it closes, so the old hourly re-check prompted on nearly every
// launch. The browser is asked only on the very first run, or when the user taps
// the weather (`locate: true`). A refused first request still saves the default,
// so the next launch doesn't ask. scripts/test-weather-location.mts holds this.

export interface SavedLocation {
  lat: number;
  lng: number;
  city: string;
  source: 'gps' | 'manual' | 'default';
  savedAt: number;
}

export const LOCATION_KEY = 'dl_weather_location_v1';
export const DEFAULT_LOCATION = { lat: 10.8231, lng: 106.6297, city: 'Ho Chi Minh City' };

export interface LocationDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Asks the browser for the device position: the call that shows the prompt. */
  getPosition: () => Promise<{ lat: number; lng: number }>;
  reverseGeocode: (lat: number, lng: number) => Promise<string>;
  now: () => number;
}

const TIMEOUT_MS = 12000;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return (await res.json()) as T;
}

const browserDeps = (): LocationDeps => ({
  storage: typeof localStorage === 'undefined' ? null : localStorage,
  getPosition: () => new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => { resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      reject,
      { timeout: 10000, maximumAge: 10 * 60 * 1000 },
    );
  }),
  reverseGeocode: async (lat, lng) => {
    const data = await fetchJson<{ city?: string; locality?: string }>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    return data.city || data.locality || '';
  },
  now: () => Date.now(),
});

export function loadSavedLocation(storage: LocationDeps['storage'] = browserDeps().storage): SavedLocation | null {
  try {
    const loc = JSON.parse(storage?.getItem(LOCATION_KEY) ?? 'null') as SavedLocation | null;
    return loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) ? loc : null;
  } catch {
    return null;
  }
}

function save(storage: LocationDeps['storage'], loc: SavedLocation): SavedLocation {
  try {
    storage?.setItem(LOCATION_KEY, JSON.stringify(loc));
  } catch {
    // Private mode or full: the location still works this session.
  }
  return loc;
}

export const setManualLocation = (lat: number, lng: number, city: string, storage = browserDeps().storage): SavedLocation =>
  save(storage, { lat, lng, city, source: 'manual', savedAt: Date.now() });

async function askForPosition(saved: SavedLocation | null, deps: LocationDeps): Promise<SavedLocation> {
  try {
    const { lat, lng } = await deps.getPosition();
    const city = await deps.reverseGeocode(lat, lng).catch(() => '');
    return save(deps.storage, { lat, lng, city: city || 'Unknown', source: 'gps', savedAt: deps.now() });
  } catch {
    // Refused or failed: an update keeps the old spot; a first run remembers the default.
    return saved ?? save(deps.storage, { ...DEFAULT_LOCATION, source: 'default', savedAt: deps.now() });
  }
}

let positionRequest: Promise<SavedLocation> | null = null;

export async function resolveWeatherLocation({ locate = false } = {}, deps: LocationDeps = browserDeps()): Promise<SavedLocation> {
  const saved = loadSavedLocation(deps.storage);
  if (saved && !locate) return saved;
  // Mount and a visibility change can both ask before the first answer: share one prompt.
  positionRequest ??= askForPosition(saved, deps).finally(() => { positionRequest = null; });
  return positionRequest;
}

// ── The forecast ────────────────────────────────────────────────────────────

export interface WeatherSnapshot {
  tempF: number;
  highF: number;
  lowF: number;
  conditionCode: number;
  conditionLabel: string;
  city: string;
  fetchedAt: number;
}

const WEATHER_CACHE_KEY = 'dl_weather_v2';
const MAX_AGE_MS = 60 * 60 * 1000;

const CONDITIONS: [maxCode: number, label: string][] = [
  [0, 'Clear'], [1, 'Mainly Clear'], [2, 'Partly Cloudy'], [3, 'Overcast'], [48, 'Fog'], [57, 'Drizzle'],
  [67, 'Rain'], [77, 'Snow'], [82, 'Rain Showers'], [86, 'Snow Showers'], [99, 'Thunderstorm'],
];
const conditionLabel = (code: number) => CONDITIONS.find(([max]) => code <= max)?.[1] ?? 'Clear';

/** The last forecast, if under an hour old. */
export function getCachedWeather(): WeatherSnapshot | null {
  try {
    const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) ?? 'null') as { snapshot: WeatherSnapshot; ts: number } | null;
    return cached && Date.now() - cached.ts < MAX_AGE_MS ? cached.snapshot : null;
  } catch {
    return null;
  }
}

interface OpenMeteo {
  current: { temperature_2m: number; weather_code: number };
  daily: { temperature_2m_max: number[]; temperature_2m_min: number[] };
}

export async function fetchWeather(lat: number, lng: number, city: string): Promise<WeatherSnapshot> {
  const data = await fetchJson<OpenMeteo>(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&temperature_unit=fahrenheit&timezone=auto');
  const snapshot: WeatherSnapshot = {
    tempF: Math.round(data.current.temperature_2m),
    highF: Math.round(data.daily.temperature_2m_max[0]),
    lowF: Math.round(data.daily.temperature_2m_min[0]),
    conditionCode: data.current.weather_code,
    conditionLabel: conditionLabel(data.current.weather_code),
    city,
    fetchedAt: Date.now(),
  };
  try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ snapshot, ts: Date.now() })); } catch { /* private mode */ }
  return snapshot;
}
