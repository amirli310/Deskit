import { ArrowLeftRight, CheckCircle2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let rp = 0, gp = 0, bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];

  return [
    Math.round((rp + m) * 255),
    Math.round((gp + m) * 255),
    Math.round((bp + m) * 255),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function getContrast(c1: [number, number, number], c2: [number, number, number]): number {
  const l1 = luminance(c1);
  const l2 = luminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function ColorContrastTool() {
  const [fgHex, setFgHex] = useState('#1E1B4B');
  const [bgHex, setBgHex] = useState('#EEF2FF');

  const fgRgb = useMemo<[number, number, number]>(() => parseHex(fgHex) ?? [30, 27, 75], [fgHex]);
  const bgRgb = useMemo<[number, number, number]>(() => parseHex(bgHex) ?? [238, 242, 255], [bgHex]);

  const fgHsl = useMemo(() => rgbToHsl(...fgRgb), [fgRgb]);
  const bgHsl = useMemo(() => rgbToHsl(...bgRgb), [bgRgb]);

  const ratio = useMemo(() => getContrast(fgRgb, bgRgb), [fgRgb, bgRgb]);

  const shades = useMemo(() => {
    const [h, s] = fgHsl;
    return [95, 85, 75, 65, 50, 40, 30, 20, 10].map((lightness) => {
      const rgb = hslToRgb(h, s, lightness);
      return rgbToHex(...rgb);
    });
  }, [fgHsl]);

  const swapColors = () => {
    setFgHex(bgHex);
    setBgHex(fgHex);
  };

  const checks = [
    { label: 'WCAG AA Normal Text', threshold: 4.5, pass: ratio >= 4.5 },
    { label: 'WCAG AA Large Text', threshold: 3.0, pass: ratio >= 3.0 },
    { label: 'WCAG AAA Normal Text', threshold: 7.0, pass: ratio >= 7.0 },
    { label: 'WCAG AAA Large Text', threshold: 4.5, pass: ratio >= 4.5 },
  ];

  const fgRgbStr = `rgb(${fgRgb.join(', ')})`;
  const fgHslStr = `hsl(${fgHsl[0]}, ${fgHsl[1]}%, ${fgHsl[2]}%)`;
  const bgRgbStr = `rgb(${bgRgb.join(', ')})`;
  const bgHslStr = `hsl(${bgHsl[0]}, ${bgHsl[1]}%, ${bgHsl[2]}%)`;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Color Controls */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 items-center">
            {/* Foreground */}
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Text / Foreground
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Foreground color picker"
                  value={rgbToHex(...fgRgb)}
                  onChange={(e) => setFgHex(e.target.value.toUpperCase())}
                  className="h-10 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0"
                />
                <input
                  type="text"
                  aria-label="Foreground HEX"
                  value={fgHex}
                  onChange={(e) => setFgHex(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between gap-2">
                  <span>{fgRgbStr}</span>
                  <CopyButton text={fgRgbStr} label="Copy" variant="subtle" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>{fgHslStr}</span>
                  <CopyButton text={fgHslStr} label="Copy" variant="subtle" />
                </div>
              </div>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={swapColors}
                aria-label="Swap foreground and background colors"
                className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            {/* Background */}
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Surface / Background
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Background color picker"
                  value={rgbToHex(...bgRgb)}
                  onChange={(e) => setBgHex(e.target.value.toUpperCase())}
                  className="h-10 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0"
                />
                <input
                  type="text"
                  aria-label="Background HEX"
                  value={bgHex}
                  onChange={(e) => setBgHex(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1.5 text-xs font-mono text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between gap-2">
                  <span>{bgRgbStr}</span>
                  <CopyButton text={bgRgbStr} label="Copy" variant="subtle" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>{bgHslStr}</span>
                  <CopyButton text={bgHslStr} label="Copy" variant="subtle" />
                </div>
              </div>
            </div>
          </div>

          {/* Shade Strip */}
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Foreground Hue Tints & Shades
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Click any swatch to set foreground
              </span>
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {shades.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setFgHex(hex)}
                  title={hex}
                  className="group space-y-1 text-center cursor-pointer"
                >
                  <div
                    className="h-9 rounded-md border border-slate-200/80 dark:border-slate-700/80 transition-transform group-hover:scale-105"
                    style={{ backgroundColor: hex }}
                  />
                  <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {hex}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Contrast Preview & WCAG Checks */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Contrast Ratio
            </h2>
            <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-50">
              {ratio.toFixed(2)}:1
            </span>
          </div>

          {/* Sample Preview */}
          <div
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-2"
            style={{
              backgroundColor: rgbToHex(...bgRgb),
              color: rgbToHex(...fgRgb),
            }}
          >
            <div className="text-lg font-bold">Readable Headline Sample</div>
            <p className="text-sm leading-relaxed opacity-95">
              Body copy at 14px should remain crisp and comfortable to scan across light and dark surfaces.
            </p>
          </div>

          {/* WCAG Checklist */}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {checks.map((item) => (
              <li key={item.label} className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300">
                  {item.label} <span className="font-mono text-slate-400">({item.threshold}:1)</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    item.pass
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {item.pass ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Pass</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Fail</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
