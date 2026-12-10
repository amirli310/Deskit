import {
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sun,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

interface GeoLocation {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface WeatherData {
  locationLabel: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    windKmh: number;
    code: number;
  };
  hourly: {
    time: string;
    tempC: number;
    code: number;
    precipProb: number;
  }[];
  daily: {
    date: string;
    code: number;
    minC: number;
    maxC: number;
    precipProb: number;
  }[];
}

const QUICK_CITIES: GeoLocation[] = [
  { name: 'New York', country: 'United States', latitude: 40.7128, longitude: -74.006 },
  { name: 'London', country: 'United Kingdom', latitude: 51.5072, longitude: -0.1276 },
  { name: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503 },
  { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 },
  { name: 'Sydney', country: 'Australia', latitude: -33.8688, longitude: 151.2093 },
];

function describeWeatherCode(code: number): { label: string; kind: 'sun' | 'cloud' | 'drizzle' | 'rain' | 'snow' | 'storm' } {
  if (code === 0) return { label: 'Clear Sky', kind: 'sun' };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', kind: 'cloud' };
  if (code === 3 || code === 45 || code === 48) return { label: 'Overcast / Fog', kind: 'cloud' };
  if (code >= 51 && code <= 57) return { label: 'Drizzle', kind: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain', kind: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', kind: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', kind: 'storm' };
  return { label: 'Cloudy', kind: 'cloud' };
}

function WeatherGlyph({ code, className = 'w-5 h-5' }: { code: number; className?: string }) {
  const { kind } = describeWeatherCode(code);
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-amber-500`} />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-500`} />;
    case 'rain':
      return <CloudRain className={`${className} text-blue-500`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-indigo-500`} />;
    default:
      return <Cloud className={`${className} text-slate-400`} />;
  }
}

const WEATHER_CACHE_KEY = 'deskkit-weather-cache';

function readWeatherCache(key: string): WeatherData | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, WeatherData>;
    return map[key] ?? null;
  } catch {
    return null;
  }
}

function writeWeatherCache(key: string, data: WeatherData) {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, WeatherData>) : {};
    map[key] = data;
    const keys = Object.keys(map);
    if (keys.length > 15) {
      delete map[keys[0]];
    }
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function WeatherTool() {
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [searchText, setSearchText] = useState('');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usingCache, setUsingCache] = useState(false);

  const formatTemp = (c: number) => {
    const val = unit === 'C' ? c : (c * 9) / 5 + 32;
    return `${Math.round(val)}°${unit}`;
  };

  const formatWind = (kmh: number) => {
    if (unit === 'C') return `${Math.round(kmh)} km/h`;
    return `${Math.round(kmh * 0.621371)} mph`;
  };

  const fetchForecast = useCallback(async (loc: GeoLocation) => {
    setLoading(true);
    setError('');
    setUsingCache(false);
    const cacheKey = `${loc.latitude.toFixed(2)},${loc.longitude.toFixed(2)}`;
    try {
      const params = new URLSearchParams({
        latitude: String(loc.latitude),
        longitude: String(loc.longitude),
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
        hourly: 'temperature_2m,weather_code,precipitation_probability',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        timezone: 'auto',
        forecast_days: '7',
      });
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
      if (!res.ok) throw new Error('Weather service unavailable');
      const data = await res.json();

      const nowIso = data.current?.time?.slice(0, 13) ?? '';
      const hourlyTimes: string[] = data.hourly?.time ?? [];
      let startIdx = hourlyTimes.findIndex((t) => t.startsWith(nowIso));
      if (startIdx < 0) startIdx = 0;

      const hourly = hourlyTimes.slice(startIdx, startIdx + 12).map((t, offset) => {
        const idx = startIdx + offset;
        return {
          time: t.slice(11, 16),
          tempC: data.hourly.temperature_2m[idx],
          code: data.hourly.weather_code[idx],
          precipProb: data.hourly.precipitation_probability[idx] ?? 0,
        };
      });

      const daily = (data.daily?.time ?? []).map((date: string, idx: number) => ({
        date,
        code: data.daily.weather_code[idx],
        minC: data.daily.temperature_2m_min[idx],
        maxC: data.daily.temperature_2m_max[idx],
        precipProb: data.daily.precipitation_probability_max[idx] ?? 0,
      }));

      const result: WeatherData = {
        locationLabel: loc.country ? `${loc.name}, ${loc.country}` : loc.name,
        current: {
          tempC: data.current.temperature_2m,
          feelsLikeC: data.current.apparent_temperature,
          humidity: data.current.relative_humidity_2m,
          windKmh: data.current.wind_speed_10m,
          code: data.current.weather_code,
        },
        hourly,
        daily,
      };
      writeWeatherCache(cacheKey, result);
      setWeather(result);
    } catch {
      const cached = readWeatherCache(cacheKey);
      if (cached) {
        setWeather(cached);
        setUsingCache(true);
      } else {
        setError('Could not load weather forecast. Connect to the internet to fetch live weather.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchForecast(QUICK_CITIES[0]);
  }, [fetchForecast]);

  const handleCitySearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`
      );
      if (!res.ok) throw new Error('City lookup failed');
      const data = await res.json();
      const first = data.results?.[0];
      if (!first) {
        setError(`No city found matching "${q}".`);
        setLoading(false);
        return;
      }
      await fetchForecast({
        name: first.name,
        country: first.country || '',
        latitude: first.latitude,
        longitude: first.longitude,
      });
    } catch {
      setError('Could not look up that city right now.');
      setLoading(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    setLoading(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void fetchForecast({
          name: 'Current Location',
          country: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        setError('Location permission denied. Search for a city instead.');
        setLoading(false);
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Search & Unit Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <form onSubmit={handleCitySearch} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search any city (e.g. Berlin, Toronto, Seoul)..."
                aria-label="Search city for weather"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>My Location</span>
            </button>

            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['C', 'F'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded cursor-pointer ${
                    unit === u
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  °{u}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Quick cities:</span>
          {QUICK_CITIES.map((city) => (
            <button
              key={city.name}
              type="button"
              onClick={() => void fetchForecast(city)}
              className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-500/60 cursor-pointer"
            >
              {city.name}
            </button>
          ))}
        </div>
      </div>

      {usingCache && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          Showing last cached local forecast (offline mode).
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-300/70 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-indigo-600 dark:text-indigo-400" />
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Loading forecast...</p>
        </div>
      ) : weather ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Current + Hourly */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{weather.locationLabel}</span>
                  </div>
                  <div className="text-4xl sm:text-5xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50 pt-1">
                    {formatTemp(weather.current.tempC)}
                  </div>
                  <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    {describeWeatherCode(weather.current.code).label}
                  </div>
                </div>

                <WeatherGlyph code={weather.current.code} className="w-14 h-14" />
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Feels Like</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatTemp(weather.current.feelsLikeC)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" />
                    <span>Humidity</span>
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {weather.current.humidity}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" />
                    <span>Wind</span>
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatWind(weather.current.windKmh)}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Next 12 Hours
              </h2>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {weather.hourly.slice(0, 6).map((h) => (
                  <div
                    key={h.time}
                    className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-center space-y-2"
                  >
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {h.time}
                    </div>
                    <WeatherGlyph code={h.code} className="w-5 h-5 mx-auto" />
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatTemp(h.tempC)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 7-Day Forecast */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              7-Day Forecast
            </h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {weather.daily.map((d, idx) => {
                const label =
                  idx === 0
                    ? 'Today'
                    : new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      });
                return (
                  <li key={d.date} className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-200 w-28 shrink-0">
                      {label}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                      <WeatherGlyph code={d.code} className="w-4 h-4 shrink-0" />
                      <span className="truncate">{describeWeatherCode(d.code).label}</span>
                    </div>
                    <div className="font-mono tabular-nums text-right shrink-0">
                      <span className="text-slate-400 dark:text-slate-500">{formatTemp(d.minC)}</span>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700">/</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatTemp(d.maxC)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
