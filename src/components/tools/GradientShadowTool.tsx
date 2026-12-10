import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

interface GradientStop {
  id: string;
  color: string;
  pos: number;
}

interface ShadowLayer {
  id: string;
  x: number;
  y: number;
  blur: number;
  spread: number;
  opacity: number;
  color: string;
  inset: boolean;
}

function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${(opacity / 100).toFixed(2)})`;
}

export function GradientShadowTool() {
  const [tab, setTab] = useState<'gradient' | 'shadow'>('gradient');

  // Gradient State
  const [gradType, setGradType] = useState<'linear' | 'radial'>('linear');
  const [angle, setAngle] = useState<number>(135);
  const [stops, setStops] = useState<GradientStop[]>([
    { id: 's1', color: '#4F46E5', pos: 0 },
    { id: 's2', color: '#06B6D4', pos: 100 },
  ]);

  // Shadow State
  const [layers, setLayers] = useState<ShadowLayer[]>([
    { id: 'l1', x: 0, y: 12, blur: 32, spread: -6, opacity: 14, color: '#0F172A', inset: false },
  ]);
  const [cardSurface, setCardSurface] = useState<'light' | 'dark'>('light');

  const gradientCssValue = useMemo(() => {
    const ordered = [...stops].sort((a, b) => a.pos - b.pos);
    const stopStr = ordered.map((s) => `${s.color} ${s.pos}%`).join(', ');
    return gradType === 'linear'
      ? `linear-gradient(${angle}deg, ${stopStr})`
      : `radial-gradient(circle, ${stopStr})`;
  }, [gradType, angle, stops]);

  const shadowCssValue = useMemo(() => {
    return layers
      .map(
        (l) =>
          `${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${hexToRgba(l.color, l.opacity)}`
      )
      .join(', ');
  }, [layers]);

  const addStop = () => {
    if (stops.length >= 5) return;
    setStops((prev) => [
      ...prev,
      { id: `s-${Date.now()}`, color: '#10B981', pos: 50 },
    ]);
  };

  const addLayer = () => {
    if (layers.length >= 3) return;
    setLayers((prev) => [
      ...prev,
      { id: `l-${Date.now()}`, x: 0, y: 4, blur: 10, spread: -2, opacity: 8, color: '#0F172A', inset: false },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setTab('gradient')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'gradient'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          CSS Gradient Builder
        </button>
        <button
          type="button"
          onClick={() => setTab('shadow')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'shadow'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Box Shadow Studio
        </button>
      </div>

      {tab === 'gradient' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['linear', 'radial'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGradType(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                      gradType === t
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={addStop}
                disabled={stops.length >= 5}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Stop</span>
              </button>
            </div>

            {gradType === 'linear' && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="grad-angle" className="text-slate-700 dark:text-slate-300">
                    Angle
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">{angle}°</span>
                </div>
                <input
                  id="grad-angle"
                  type="range"
                  min={0}
                  max={360}
                  value={angle}
                  onChange={(e) => setAngle(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {stops.map((stop, idx) => (
                <div key={stop.id} className="flex items-center gap-3">
                  <input
                    type="color"
                    aria-label={`Color stop ${idx + 1}`}
                    value={stop.color}
                    onChange={(e) =>
                      setStops((prev) =>
                        prev.map((s) =>
                          s.id === stop.id ? { ...s, color: e.target.value.toUpperCase() } : s
                        )
                      )
                    }
                    className="h-9 w-10 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0"
                  />
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-300 w-16 shrink-0">
                    {stop.color}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    aria-label={`Stop ${idx + 1} position`}
                    value={stop.pos}
                    onChange={(e) =>
                      setStops((prev) =>
                        prev.map((s) =>
                          s.id === stop.id ? { ...s, pos: Number(e.target.value) } : s
                        )
                      )
                    }
                    className="flex-1 accent-indigo-600 cursor-pointer"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-500 w-9 text-right">
                    {stop.pos}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setStops((prev) => (prev.length > 2 ? prev.filter((s) => s.id !== stop.id) : prev))
                    }
                    disabled={stops.length <= 2}
                    aria-label="Remove color stop"
                    className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Presets */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
              {[
                { label: 'Indigo Sky', stops: ['#4F46E5', '#06B6D4'] },
                { label: 'Sunset', stops: ['#F59E0B', '#EF4444'] },
                { label: 'Emerald', stops: ['#059669', '#34D399'] },
                { label: 'Slate', stops: ['#0F172A', '#334155'] },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setStops([
                      { id: 'p1', color: preset.stops[0], pos: 0 },
                      { id: 'p2', color: preset.stops[1], pos: 100 },
                    ])
                  }
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Preview + Code */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div
              className="h-64 rounded-xl border border-slate-200/70 dark:border-slate-700/60"
              style={{ background: gradientCssValue }}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  CSS Rule
                </span>
                <CopyButton text={`background: ${gradientCssValue};`} label="Copy CSS" variant="primary" />
              </div>
              <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                {`background: ${gradientCssValue};`}
              </pre>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Shadow Layers */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Shadow Layers ({layers.length}/3)
              </h2>
              <button
                type="button"
                onClick={addLayer}
                disabled={layers.length >= 3}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Layer</span>
              </button>
            </div>

            <div className="space-y-6 divide-y divide-slate-100 dark:divide-slate-800">
              {layers.map((layer, idx) => (
                <div key={layer.id} className={idx > 0 ? 'pt-5 space-y-3' : 'space-y-3'}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Layer {idx + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={layer.inset}
                          onChange={(e) =>
                            setLayers((prev) =>
                              prev.map((l) =>
                                l.id === layer.id ? { ...l, inset: e.target.checked } : l
                              )
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-700 text-indigo-600"
                        />
                        <span>Inset</span>
                      </label>
                      <input
                        type="color"
                        aria-label={`Layer ${idx + 1} shadow color`}
                        value={layer.color}
                        onChange={(e) =>
                          setLayers((prev) =>
                            prev.map((l) =>
                              l.id === layer.id ? { ...l, color: e.target.value.toUpperCase() } : l
                            )
                          )
                        }
                        className="h-7 w-8 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5"
                      />
                      {layers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLayers((prev) => prev.filter((l) => l.id !== layer.id))}
                          aria-label="Remove shadow layer"
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {(
                      [
                        { key: 'x', label: 'X Offset', min: -40, max: 40, unit: 'px' },
                        { key: 'y', label: 'Y Offset', min: -40, max: 60, unit: 'px' },
                        { key: 'blur', label: 'Blur', min: 0, max: 80, unit: 'px' },
                        { key: 'spread', label: 'Spread', min: -30, max: 30, unit: 'px' },
                        { key: 'opacity', label: 'Opacity', min: 1, max: 80, unit: '%' },
                      ] as const
                    ).map((s) => (
                      <div key={s.key} className="space-y-1">
                        <div className="flex justify-between text-slate-600 dark:text-slate-400">
                          <span>{s.label}</span>
                          <span className="font-mono tabular-nums">
                            {layer[s.key]}{s.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          value={layer[s.key]}
                          onChange={(e) =>
                            setLayers((prev) =>
                              prev.map((l) =>
                                l.id === layer.id ? { ...l, [s.key]: Number(e.target.value) } : l
                              )
                            )
                          }
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Shadow Preview */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Surface Preview
              </h2>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['light', 'dark'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCardSurface(s)}
                    className={`px-3 py-1 text-xs font-medium rounded capitalize cursor-pointer ${
                      cardSurface === s
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`h-64 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center p-8 ${
                cardSurface === 'light' ? 'bg-slate-50' : 'bg-slate-950'
              }`}
            >
              <div
                className={`w-56 h-32 rounded-xl flex items-center justify-center text-xs font-medium border ${
                  cardSurface === 'light'
                    ? 'bg-white border-slate-200/70 text-slate-700'
                    : 'bg-slate-900 border-slate-800 text-slate-200'
                }`}
                style={{ boxShadow: shadowCssValue }}
              >
                Preview Card
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  CSS Rule
                </span>
                <CopyButton text={`box-shadow: ${shadowCssValue};`} label="Copy CSS" variant="primary" />
              </div>
              <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap">
                {`box-shadow: ${shadowCssValue};`}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
