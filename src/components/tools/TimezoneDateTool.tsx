import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

const WORLD_ZONES: { zone: string; label: string }[] = [
  { zone: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { zone: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { zone: 'America/Denver', label: 'Denver (MT)' },
  { zone: 'America/Chicago', label: 'Chicago (CT)' },
  { zone: 'America/New_York', label: 'New York (ET)' },
  { zone: 'America/Sao_Paulo', label: 'São Paulo (BRT)' },
  { zone: 'Europe/London', label: 'London (GMT/BST)' },
  { zone: 'Europe/Paris', label: 'Paris / Berlin (CET)' },
  { zone: 'Asia/Dubai', label: 'Dubai (GST)' },
  { zone: 'Asia/Kolkata', label: 'Mumbai / Delhi (IST)' },
  { zone: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { zone: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { zone: 'Australia/Sydney', label: 'Sydney (AEST)' },
];

function getLocalZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentTimeString(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function zonedWallTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const approxUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0));

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(approxUtc).map((p) => [p.type, p.value])
  );
  const zonedMs = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour === '24' ? '00' : parts.hour),
    Number(parts.minute)
  );
  const diff = approxUtc.getTime() - zonedMs;
  return new Date(approxUtc.getTime() + diff);
}

export function TimezoneDateTool() {
  const [tab, setTab] = useState<'timezone' | 'dates'>('timezone');

  // Timezone state
  const localZone = useMemo(() => getLocalZone(), []);
  const [sourceZone, setSourceZone] = useState<string>(localZone);
  const [refDate, setRefDate] = useState<string>(getTodayDateString);
  const [refTime, setRefTime] = useState<string>(getCurrentTimeString);
  const [selectedZones, setSelectedZones] = useState<string[]>([
    'America/New_York',
    'Europe/London',
    'Asia/Tokyo',
    'Australia/Sydney',
  ]);
  const [addZoneChoice, setAddZoneChoice] = useState<string>('Asia/Dubai');

  // Date Difference state
  const [startDate, setStartDate] = useState<string>(getTodayDateString);
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  // Date Offset state
  const [baseDate, setBaseDate] = useState<string>(getTodayDateString);
  const [offsetDir, setOffsetDir] = useState<'add' | 'sub'>('add');
  const [offsetAmount, setOffsetAmount] = useState<number>(14);
  const [offsetUnit, setOffsetUnit] = useState<'days' | 'weeks' | 'months'>('days');

  const referenceInstant = useMemo(() => {
    if (!refDate || !refTime) return new Date();
    try {
      return zonedWallTimeToUtc(refDate, refTime, sourceZone);
    } catch {
      return new Date();
    }
  }, [refDate, refTime, sourceZone]);

  const dateDiff = useMemo(() => {
    const a = new Date(`${startDate}T00:00:00Z`);
    const b = new Date(`${endDate}T00:00:00Z`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
    const totalDays = Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
    const absDays = Math.abs(totalDays);
    const weeks = Math.floor(absDays / 7);
    const remDays = absDays % 7;

    // Count weekdays (Mon-Fri)
    let weekdays = 0;
    const minDate = a <= b ? new Date(a) : new Date(b);
    const maxDate = a <= b ? b : a;
    while (minDate < maxDate) {
      const day = minDate.getUTCDay();
      if (day !== 0 && day !== 6) weekdays++;
      minDate.setUTCDate(minDate.getUTCDate() + 1);
    }

    return { totalDays, absDays, weeks, remDays, weekdays };
  }, [startDate, endDate]);

  const offsetResult = useMemo(() => {
    const d = new Date(`${baseDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return null;
    const sign = offsetDir === 'add' ? 1 : -1;
    const amt = Math.max(0, offsetAmount || 0) * sign;
    if (offsetUnit === 'days') d.setDate(d.getDate() + amt);
    else if (offsetUnit === 'weeks') d.setDate(d.getDate() + amt * 7);
    else d.setMonth(d.getMonth() + amt);

    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [baseDate, offsetDir, offsetAmount, offsetUnit]);

  const allZoneOptions = useMemo(() => {
    const hasLocal = WORLD_ZONES.some((z) => z.zone === localZone);
    return hasLocal ? WORLD_ZONES : [{ zone: localZone, label: `Local (${localZone})` }, ...WORLD_ZONES];
  }, [localZone]);

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setTab('timezone')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'timezone'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          World Time Converter
        </button>
        <button
          type="button"
          onClick={() => setTab('dates')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'dates'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Date Calculator
        </button>
      </div>

      {tab === 'timezone' ? (
        <div className="space-y-6">
          {/* Reference Time Selector */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Reference Time
              </h2>
              <button
                type="button"
                onClick={() => {
                  setRefDate(getTodayDateString());
                  setRefTime(getCurrentTimeString());
                  setSourceZone(localZone);
                }}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Reset to now
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="tz-source" className="text-xs text-slate-600 dark:text-slate-400">
                  Source Time Zone
                </label>
                <select
                  id="tz-source"
                  value={sourceZone}
                  onChange={(e) => setSourceZone(e.target.value)}
                  className={inputClass}
                >
                  {allZoneOptions.map((z) => (
                    <option key={z.zone} value={z.zone}>
                      {z.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="tz-date" className="text-xs text-slate-600 dark:text-slate-400">
                  Date
                </label>
                <input
                  id="tz-date"
                  type="date"
                  value={refDate}
                  onChange={(e) => setRefDate(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="tz-time" className="text-xs text-slate-600 dark:text-slate-400">
                  Time
                </label>
                <input
                  id="tz-time"
                  type="time"
                  value={refTime}
                  onChange={(e) => setRefTime(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          </div>

          {/* Comparison Grid */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Compared Cities
              </h2>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Add timezone"
                  value={addZoneChoice}
                  onChange={(e) => setAddZoneChoice(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  {allZoneOptions.map((z) => (
                    <option key={z.zone} value={z.zone}>
                      {z.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedZones.includes(addZoneChoice)) {
                      setSelectedZones((prev) => [...prev, addZoneChoice]);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {selectedZones.map((zone) => {
                const meta = allZoneOptions.find((z) => z.zone === zone);
                const timeDisplay = new Intl.DateTimeFormat(undefined, {
                  timeZone: zone,
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                }).format(referenceInstant);
                const dateDisplay = new Intl.DateTimeFormat(undefined, {
                  timeZone: zone,
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                }).format(referenceInstant);

                return (
                  <div
                    key={zone}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {meta?.label || zone}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {dateDisplay}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-base sm:text-lg font-semibold text-indigo-600 dark:text-indigo-400">
                        {timeDisplay}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedZones((prev) => prev.filter((z) => z !== zone))}
                        aria-label={`Remove ${zone}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Date Difference */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Days Between Two Dates
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="date-start" className="text-xs text-slate-600 dark:text-slate-400">
                  Start Date
                </label>
                <input
                  id="date-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="date-end" className="text-xs text-slate-600 dark:text-slate-400">
                  End Date
                </label>
                <input
                  id="date-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {dateDiff && (
              <dl className="pt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Total Days</dt>
                  <dd className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                    {dateDiff.absDays} days
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Weeks + Days</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {dateDiff.weeks} weeks, {dateDiff.remDays} days
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Weekdays (Mon–Fri)</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {dateDiff.weekdays} workdays
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {/* Add / Subtract Date */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Add or Subtract Time
            </h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="date-base" className="text-xs text-slate-600 dark:text-slate-400">
                  Starting Date
                </label>
                <input
                  id="date-base"
                  type="date"
                  value={baseDate}
                  onChange={(e) => setBaseDate(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <select
                  aria-label="Add or subtract"
                  value={offsetDir}
                  onChange={(e) => setOffsetDir(e.target.value as 'add' | 'sub')}
                  className={inputClass}
                >
                  <option value="add">Add (+)</option>
                  <option value="sub">Subtract (−)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  aria-label="Amount"
                  value={offsetAmount}
                  onChange={(e) => setOffsetAmount(Number(e.target.value))}
                  className={`${inputClass} font-mono tabular-nums`}
                />
                <select
                  aria-label="Unit"
                  value={offsetUnit}
                  onChange={(e) => setOffsetUnit(e.target.value as 'days' | 'weeks' | 'months')}
                  className={inputClass}
                >
                  <option value="days">Days</option>
                  <option value="weeks">Weeks</option>
                  <option value="months">Months</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Resulting Date</div>
              <div className="mt-1 text-lg font-semibold text-indigo-600 dark:text-indigo-400">
                {offsetResult || '—'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
