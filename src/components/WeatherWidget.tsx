import { useEffect, useState } from 'react';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Pencil, Sun, type LucideIcon } from 'lucide-react';
import { fetchWeather, getCachedWeather, resolveWeatherLocation, setManualLocation, type SavedLocation, type WeatherSnapshot } from '../lib/weather';
import { cn } from '../lib/utils';
import { showToast } from '../state/ui';

/** Returning to the app within this window reuses the forecast already shown. */
const FRESH_MS = 30 * 60 * 1000;

/** WMO weather codes, by the highest code each icon covers. */
const ICONS: [number, LucideIcon, string][] = [
  [1, Sun, 'text-amber-500'], [2, CloudSun, 'text-amber-500'], [3, Cloud, 'text-sky-400'], [48, CloudFog, 'text-slate-400'],
  [67, CloudRain, 'text-blue-500'], [77, CloudSnow, 'text-indigo-300'], [82, CloudRain, 'text-blue-500'],
  [86, CloudSnow, 'text-indigo-300'], [99, CloudLightning, 'text-violet-500'],
];

function WeatherIcon({ code }: { code: number }) {
  const [, Icon, color] = ICONS.find(([max]) => code <= max) ?? ICONS[0];
  return <Icon className={cn('shrink-0', color)} size={28} />;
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
        <button type="button" onClick={() => { setDraft(city); }} className="p-0.5 hover:text-brand transition-colors" aria-label="Change city">
          <Pencil size={8} />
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
    // min-w-0 + truncation: on a narrow phone the weather gives way, never the logo or buttons.
    <div className="flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-1.5 transition-all hover:bg-[var(--bg-secondary)] rounded-xl ml-1 sm:ml-4 min-w-0">
      <button type="button" onClick={updateLocation} aria-label="Update weather to my current location" title="Update weather to my current location"
        className="relative shrink-0 active:scale-95 transition-transform">
        <WeatherIcon code={weather.conditionCode} />
        {busy && <span className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-brand rounded-full dot-pulse" />}
      </button>
      <div className="hidden lg:flex flex-col leading-tight">
        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold tracking-tighter text-[var(--text-primary)]">{weather.tempF}°F</span>
          <span className="text-[11px] uppercase font-bold tracking-widest opacity-60 flex items-center gap-1 text-[var(--text-secondary)]">
            <CityEditor city={weather.city} onPick={pickCity} />
          </span>
        </div>
        <span className="text-[11px] font-bold tracking-tight opacity-70 text-[var(--text-secondary)]">
          {weather.highF}°F / {weather.lowF}°F · {weather.conditionLabel}
        </span>
      </div>
      {/* On a phone there's no pencil, so the whole reading is the tap target. */}
      <button type="button" onClick={updateLocation} aria-label="Update weather to my current location"
        className="flex lg:hidden flex-col leading-tight text-left min-w-0 overflow-hidden">
        <span className="flex items-baseline gap-1 min-w-0">
          <span className="text-sm font-bold tracking-tighter text-[var(--text-primary)] shrink-0">{weather.tempF}°F</span>
          <span className="text-[9px] uppercase font-bold tracking-tight opacity-60 truncate max-w-[50px] text-[var(--text-secondary)]">{weather.city}</span>
        </span>
        <span className="text-[11px] font-bold tracking-tight opacity-70 text-[var(--text-secondary)] truncate">{weather.conditionLabel}</span>
      </button>
    </div>
  );
}
