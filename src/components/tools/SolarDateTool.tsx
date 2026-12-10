import { ArrowLeftRight, Calendar, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

const SOLAR_MONTHS = [
  { num: 1, en: 'Farvardin', fa: 'فروردین', days: 31 },
  { num: 2, en: 'Ordibehesht', fa: 'اردیبهشت', days: 31 },
  { num: 3, en: 'Khordad', fa: 'خرداد', days: 31 },
  { num: 4, en: 'Tir', fa: 'تیر', days: 31 },
  { num: 5, en: 'Mordad', fa: 'مرداد', days: 31 },
  { num: 6, en: 'Shahrivar', fa: 'شهریور', days: 31 },
  { num: 7, en: 'Mehr', fa: 'مهر', days: 30 },
  { num: 8, en: 'Aban', fa: 'آبان', days: 30 },
  { num: 9, en: 'Azar', fa: 'آذر', days: 30 },
  { num: 10, en: 'Dey', fa: 'دی', days: 30 },
  { num: 11, en: 'Bahman', fa: 'بهمن', days: 30 },
  { num: 12, en: 'Esfand', fa: 'اسفند', days: 29 },
] as const;

const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];

// Standard Borkowski Solar Hijri (Jalaali) <-> Julian Day Number <-> Gregorian conversion
const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number): number {
  return ~~(a / b);
}

function mod(a: number, b: number): number {
  return a - ~~(a / b) * b;
}

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) {
    throw new Error(`Year ${jy} out of range`);
  }

  for (let i = 1; i < bl; i++) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

export function isSolarLeapYear(jy: number): boolean {
  try {
    return jalCal(jy).leap === 0;
  } catch {
    return false;
  }
}

export function isGregorianLeapYear(gy: number): boolean {
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToSolar(gy: number, gm: number, gd: number) {
  return d2j(g2d(gy, gm, gd));
}

export function solarToGregorian(jy: number, jm: number, jd: number) {
  return d2g(j2d(jy, jm, jd));
}

function getSolarMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isSolarLeapYear(jy) ? 30 : 29;
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function SolarDateTool() {
  const todayIso = useMemo(() => getTodayIso(), []);
  const todayParts = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    return { y, m, d, solar: gregorianToSolar(y, m, d) };
  }, [todayIso]);

  const [mode, setMode] = useState<'g2s' | 's2g'>('g2s');

  // Gregorian -> Solar inputs
  const [gDateStr, setGDateStr] = useState<string>(todayIso);

  // Solar -> Gregorian inputs
  const [sYear, setSYear] = useState<number>(todayParts.solar.jy);
  const [sMonth, setSMonth] = useState<number>(todayParts.solar.jm);
  const [sDay, setSDay] = useState<number>(todayParts.solar.jd);

  const maxSolarDay = useMemo(() => getSolarMonthLength(sYear, sMonth), [sYear, sMonth]);
  const clampedSDay = Math.min(sDay, maxSolarDay);

  const g2sResult = useMemo(() => {
    const parts = gDateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const [gy, gm, gd] = parts;
    if (gy < 622 || gy > 3798) return null;
    try {
      const solar = gregorianToSolar(gy, gm, gd);
      const dt = new Date(Date.UTC(gy, gm - 1, gd));
      const dow = dt.getUTCDay();
      const monthInfo = SOLAR_MONTHS[solar.jm - 1];
      const solarIso = `${solar.jy}-${pad2(solar.jm)}-${pad2(solar.jd)}`;
      const dayOfYear =
        solar.jm <= 6
          ? (solar.jm - 1) * 31 + solar.jd
          : 186 + (solar.jm - 7) * 30 + solar.jd;

      return {
        ...solar,
        solarIso,
        solarSlash: `${solar.jy}/${pad2(solar.jm)}/${pad2(solar.jd)}`,
        monthEn: monthInfo.en,
        monthFa: monthInfo.fa,
        weekdayEn: WEEKDAYS_EN[dow],
        weekdayFa: WEEKDAYS_FA[dow],
        isLeap: isSolarLeapYear(solar.jy),
        dayOfYear,
      };
    } catch {
      return null;
    }
  }, [gDateStr]);

  const s2gResult = useMemo(() => {
    if (sYear < 1 || sYear > 3177 || sMonth < 1 || sMonth > 12 || clampedSDay < 1) return null;
    try {
      const g = solarToGregorian(sYear, sMonth, clampedSDay);
      const dt = new Date(Date.UTC(g.gy, g.gm - 1, g.gd));
      const dow = dt.getUTCDay();
      const gIso = `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
      const gReadable = `${WEEKDAYS_EN[dow]}, ${GREGORIAN_MONTHS[g.gm - 1]} ${g.gd}, ${g.gy}`;
      return {
        ...g,
        gIso,
        gSlash: `${g.gy}/${pad2(g.gm)}/${pad2(g.gd)}`,
        gReadable,
        weekdayEn: WEEKDAYS_EN[dow],
        weekdayFa: WEEKDAYS_FA[dow],
        isLeap: isGregorianLeapYear(g.gy),
      };
    } catch {
      return null;
    }
  }, [sYear, sMonth, clampedSDay]);

  const handleResetToday = () => {
    const nowIso = getTodayIso();
    const [y, m, d] = nowIso.split('-').map(Number);
    const s = gregorianToSolar(y, m, d);
    setGDateStr(nowIso);
    setSYear(s.jy);
    setSMonth(s.jm);
    setSDay(s.jd);
  };

  const handleSwap = () => {
    if (mode === 'g2s' && g2sResult) {
      setSYear(g2sResult.jy);
      setSMonth(g2sResult.jm);
      setSDay(g2sResult.jd);
      setMode('s2g');
    } else if (mode === 's2g' && s2gResult) {
      setGDateStr(s2gResult.gIso);
      setMode('g2s');
    } else {
      setMode((m) => (m === 'g2s' ? 's2g' : 'g2s'));
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Mode & Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('g2s')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'g2s'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Gregorian &rarr; Solar
          </button>
          <button
            type="button"
            onClick={() => setMode('s2g')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              mode === 's2g'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Solar &rarr; Gregorian
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap Direction</span>
          </button>
          <button
            type="button"
            onClick={handleResetToday}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Today</span>
          </button>
        </div>
      </div>

      {/* Main Converter Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Card */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {mode === 'g2s' ? 'Gregorian Input Date' : 'Solar (Shamsi / Jalali) Input Date'}
            </h2>
          </div>

          {mode === 'g2s' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="gregorian-input" className="block text-xs text-slate-600 dark:text-slate-400">
                  Select Gregorian Date
                </label>
                <input
                  id="gregorian-input"
                  type="date"
                  value={gDateStr}
                  onChange={(e) => setGDateStr(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  { label: 'Nowruz (1405)', value: '2026-03-21' },
                  { label: 'Today', value: todayIso },
                  { label: 'New Year 2027', value: '2027-01-01' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setGDateStr(preset.value)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500/60 cursor-pointer truncate"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="solar-year" className="block text-xs text-slate-600 dark:text-slate-400">
                    Year
                  </label>
                  <input
                    id="solar-year"
                    type="number"
                    min={1}
                    max={3177}
                    value={sYear}
                    onChange={(e) => setSYear(Math.max(1, Math.min(3177, Number(e.target.value) || 1405)))}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="solar-month" className="block text-xs text-slate-600 dark:text-slate-400">
                    Month
                  </label>
                  <select
                    id="solar-month"
                    value={sMonth}
                    onChange={(e) => setSMonth(Number(e.target.value))}
                    className={inputClass}
                  >
                    {SOLAR_MONTHS.map((m) => (
                      <option key={m.num} value={m.num}>
                        {m.num}. {m.en} ({m.fa})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="solar-day" className="block text-xs text-slate-600 dark:text-slate-400">
                    Day (1–{maxSolarDay})
                  </label>
                  <input
                    id="solar-day"
                    type="number"
                    min={1}
                    max={maxSolarDay}
                    value={clampedSDay}
                    onChange={(e) =>
                      setSDay(Math.max(1, Math.min(maxSolarDay, Number(e.target.value) || 1)))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  { label: '1 Farvardin', y: sYear, m: 1, d: 1 },
                  { label: 'Today (Solar)', y: todayParts.solar.jy, m: todayParts.solar.jm, d: todayParts.solar.jd },
                  { label: 'Yalda (30 Azar)', y: sYear, m: 9, d: 30 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSYear(preset.y);
                      setSMonth(preset.m);
                      setSDay(preset.d);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500/60 cursor-pointer truncate"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Today Snapshot Strip */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
            <div className="text-slate-500 dark:text-slate-400 font-medium">Today Reference</div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Gregorian</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{todayIso}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Solar (Shamsi)</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {todayParts.solar.jy}-{pad2(todayParts.solar.jm)}-{pad2(todayParts.solar.jd)}
              </span>
            </div>
          </div>
        </div>

        {/* Output Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          {mode === 'g2s' ? (
            g2sResult ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Solar Hijri (Shamsi / Jalali) Date
                    </div>
                    <div className="text-3xl sm:text-4xl font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                      {g2sResult.solarIso}
                    </div>
                    <div className="text-base font-medium text-slate-800 dark:text-slate-200">
                      {g2sResult.weekdayEn}, {g2sResult.jd} {g2sResult.monthEn} {g2sResult.jy}
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-300" dir="rtl">
                      {g2sResult.weekdayFa}، {g2sResult.jd} {g2sResult.monthFa} {g2sResult.jy}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <CopyButton text={g2sResult.solarIso} label="Copy YYYY-MM-DD" variant="subtle" />
                    <CopyButton text={g2sResult.solarSlash} label="Copy Slash" variant="subtle" />
                  </div>
                </div>

                <dl className="pt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Solar Format (Slash)</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {g2sResult.solarSlash}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Month</dt>
                    <dd className="text-slate-900 dark:text-slate-100">
                      {g2sResult.monthEn} ({g2sResult.monthFa}) &middot; Month {g2sResult.jm}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Day of Solar Year</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      Day {g2sResult.dayOfYear} of {g2sResult.isLeap ? 366 : 365}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400">Solar Leap Year (Kabiseh)</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {g2sResult.isLeap ? 'Yes (366 days)' : 'No (365 days)'}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                Enter a valid Gregorian date between year 622 and 3798.
              </p>
            )
          ) : s2gResult ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Gregorian Date
                  </div>
                  <div className="text-3xl sm:text-4xl font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                    {s2gResult.gIso}
                  </div>
                  <div className="text-base font-medium text-slate-800 dark:text-slate-200">
                    {s2gResult.gReadable}
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300" dir="rtl">
                    {s2gResult.weekdayFa} &middot; {clampedSDay} {SOLAR_MONTHS[sMonth - 1].fa} {sYear}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <CopyButton text={s2gResult.gIso} label="Copy YYYY-MM-DD" variant="subtle" />
                  <CopyButton text={s2gResult.gReadable} label="Copy Full Date" variant="subtle" />
                </div>
              </div>

              <dl className="pt-4 border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Gregorian Slash Format</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {s2gResult.gSlash}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Weekday</dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {s2gResult.weekdayEn} ({s2gResult.weekdayFa})
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Gregorian Leap Year</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100">
                    {s2gResult.isLeap ? 'Yes (366 days)' : 'No (365 days)'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Solar Leap Year ({sYear})</dt>
                  <dd className="font-medium text-slate-900 dark:text-slate-100">
                    {isSolarLeapYear(sYear) ? 'Yes (Esfand has 30 days)' : 'No (Esfand has 29 days)'}
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Enter a valid Solar date (year 1–3177).
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
