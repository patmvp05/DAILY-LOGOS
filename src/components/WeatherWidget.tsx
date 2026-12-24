import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Pencil, Sun, type LucideIcon } from 'lucide-react';
import { fetchWeather, getCachedWeather, resolveWeatherLocation, setManualLocation, type SavedLocation, type WeatherSnapshot } from '../lib/weather';
import { showToast } from '../state/ui';

/** Returning to the app within this window reuses the forecast already shown. */
const FRESH_MS = 30 * 60 * 1000;

/** WMO weather codes, by the highest code each icon covers. */
const ICONS: [number, LucideIcon][] = [
  [1, Sun], [2, CloudSun], [3, Cloud], [48, CloudFog], [67, CloudRain], [77, CloudSnow], [82, CloudRain], [86, CloudSnow], [99, CloudLightning],
];

function WeatherIcon({ code }: { code: number }) {
  const [, Icon] = ICONS.find(([max]) => code <= max) ?? ICONS[0];
  return <Icon className="shrink-0" size={22} />;
}

/** Launch and visibility loads pass nothing: the saved location, never a prompt. */
async function loadForecast({ locate = false, manual }: { locate?: boolean; manual?: SavedLocation } = {}): Promise<WeatherSnapshot | null> {
  if (!navigator.onLine) return null;
  const loc = manual ?? await resolveWeatherLocation({ locate });
  const cached = getCachedWeather();
  const reuse = !locate && !manual && cached?.city === loc.city && Date.now() - cached.fetchedAt < FRESH_MS;
  return reuse ? cached : fetchWeather(loc.lat, loc.lng, loc.city);
}

interface Nominatim { lat: string; lon: string; display_name: string }

/** A typed-in city. nominatim.openstreetmap.org must stay in index.html's CSP connect-src. */
async function lookupCity(q: string): Promise<SavedLocation | null> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`);
  const [hit] = (await res.json()) as (Nominatim | undefined)[];
  return hit ? setManualLocation(parseFloat(hit.lat), parseFloat(hit.lon), hit.display_name.split(',')[0]) : null;
}

function CityEditor({ city, onPick }: { city: string; onPick: (q: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <>
        {city}
        <button type="button" onClick={() => { setDraft(city); }} className="p-1.5" aria-label="Change city">
          <Pencil size={13} />
        </button>
      </>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); setDraft(null); if (draft.trim()) onPick(draft.trim()); }} className="flex">
      <input autoFocus className="bg-transparent border-b border-current outline-none w-20" value={draft}
        onChange={(e) => { setDraft(e.target.value); }} onBlur={() => { if (!draft) setDraft(null); }} />
    </form>
  );
}

const logError = (e: unknown) => { console.error('Weather refresh failed', e); };

export default function WeatherWidget() {
  const [weather, setWeather] = useState(getCachedWeather);
  const [busy, setBusy] = useState(false);

  // iOS forgets a location grant on every close, so launches and returns to the
  // app must never ask: only the tap below passes `locate: true`.
  useEffect(() => {
    const load = () => { loadForecast().then((w) => { if (w) setWeather(w); }, logError); };
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const refresh = async (where: Parameters<typeof loadForecast>[0]) => {
    setBusy(true);
    try {
      const w = await loadForecast(where);
      if (w) setWeather(w);
    } catch (e) {
      logError(e);
    } finally {
      setBusy(false);
    }
  };

  const updateLocation = () => {
    if (!busy) void refresh({ locate: true });
  };

  const pickCity = (q: string) => {
    lookupCity(q).then(
      (manual) => manual ? refresh({ manual }) : showToast("Couldn't find that place. Try a city name.", 'error'),
      (e: unknown) => { console.error('Manual location failed', e); showToast("Couldn't look up that place right now.", 'error'); },
    );
  };

  if (!weather) return null;
  return (
    <div className="flex items-center gap-3 min-w-0">
      <button type="button" onClick={updateLocation} aria-label={`${weather.tempF} degrees, ${weather.conditionLabel} in ${weather.city}. Update to my current location`} title="Update weather to my current location"
        className="relative shrink-0 flex items-center gap-1.5 min-h-[44px] text-[16px] font-bold tabular-nums active:scale-95 transition-transform">
        <WeatherIcon code={weather.conditionCode} />
        {weather.tempF}°F
        {busy && <span className="absolute top-1 -right-2 w-1.5 h-1.5 bg-accent rounded-full dot-pulse" />}
      </button>
      <span className="hidden lg:flex items-center gap-1.5 text-[15px] font-medium text-[var(--text-secondary)] whitespace-nowrap">
        {weather.conditionLabel}, {weather.highF}° / {weather.lowF}°, <CityEditor city={weather.city} onPick={pickCity} />
      </span>
    </div>
  );
}
