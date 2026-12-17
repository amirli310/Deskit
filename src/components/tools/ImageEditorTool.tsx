import {
  Sliders,
  Download,
  Image as ImageIcon,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Undo,
  Redo,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CopyButton } from '../CopyButton';

interface HistoryState {
  brightness: number;
  contrast: number;
  saturation: number;
  sepia: number;
  grayscale: number;
  hue: number;
  blur: number;
  sharpen: boolean;
  vignette: boolean;
  invert: boolean;
  rotation: number; // 0, 90, 180, 270
  flipH: boolean;
  flipV: boolean;
}

const DEFAULT_STATE: HistoryState = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sepia: 0,
  grayscale: 0,
  hue: 0,
  blur: 0,
  sharpen: false,
  vignette: false,
  invert: false,
  rotation: 0,
  flipH: false,
  flipV: false,
};

const FILTERS = [
  { name: 'Normal', state: DEFAULT_STATE },
  {
    name: 'Vivid',
    state: { ...DEFAULT_STATE, brightness: 105, contrast: 125, saturation: 135 },
  },
  {
    name: 'Noir',
    state: { ...DEFAULT_STATE, grayscale: 100, contrast: 130, brightness: 95 },
  },
  {
    name: 'Vintage',
    state: { ...DEFAULT_STATE, sepia: 60, contrast: 110, brightness: 95 },
  },
  {
    name: 'Cinematic',
    state: { ...DEFAULT_STATE, contrast: 120, saturation: 110, brightness: 90, vignette: true },
  },
  {
    name: 'Cool Tone',
    state: { ...DEFAULT_STATE, hue: 190, saturation: 115, brightness: 102 },
  },
];

export function ImageEditorTool() {
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('edited-image');
  const [state, setState] = useState<HistoryState>(DEFAULT_STATE);
  const [history, setHistory] = useState<HistoryState[]>([DEFAULT_STATE]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'adjust' | 'filters' | 'transform'>('adjust');

  const [outputUrl, setOutputUrl] = useState<string>('');
  const [outputSize, setOutputSize] = useState<number>(0);
  const [processing, setProcessing] = useState<boolean>(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl(url);
      setFileName(file.name.replace(/\.[^.]+$/, '') || 'edited-image');
      setState(DEFAULT_STATE);
      setHistory([DEFAULT_STATE]);
      setHistoryIdx(0);
    };
    img.src = url;
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
    e.target.value = '';
  };

  const pushState = (next: HistoryState) => {
    const trimmed = history.slice(0, historyIdx + 1);
    setHistory([...trimmed, next]);
    setHistoryIdx(trimmed.length);
    setState(next);
  };

  const updateState = (patch: Partial<HistoryState>) => {
    const next = { ...state, ...patch };
    setState(next);
  };

  const commitState = (next: HistoryState) => {
    pushState(next);
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      const idx = historyIdx - 1;
      setHistoryIdx(idx);
      setState(history[idx]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      const idx = historyIdx + 1;
      setHistoryIdx(idx);
      setState(history[idx]);
    }
  };

  // Render on canvas and generate output blob
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !sourceUrl) return;

    setProcessing(true);
    const canvas = document.createElement('canvas');
    let w = img.naturalWidth;
    let h = img.naturalHeight;

    if (state.rotation === 90 || state.rotation === 270) {
      canvas.width = h;
      canvas.height = w;
    } else {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setProcessing(false);
      return;
    }

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((state.rotation * Math.PI) / 180);
    if (state.flipH) ctx.scale(-1, 1);
    if (state.flipV) ctx.scale(1, -1);

    // Apply CSS filters
    const filterStrs: string[] = [];
    if (state.brightness !== 100) filterStrs.push(`brightness(${state.brightness}%)`);
    if (state.contrast !== 100) filterStrs.push(`contrast(${state.contrast}%)`);
    if (state.saturation !== 100) filterStrs.push(`saturate(${state.saturation}%)`);
    if (state.sepia > 0) filterStrs.push(`sepia(${state.sepia}%)`);
    if (state.grayscale > 0) filterStrs.push(`grayscale(${state.grayscale}%)`);
    if (state.hue !== 0) filterStrs.push(`hue-rotate(${state.hue}deg`);
    if (state.blur > 0) filterStrs.push(`blur(${state.blur}px)`);
    if (state.invert) filterStrs.push(`invert(100%)`);

    ctx.filter = filterStrs.length > 0 ? filterStrs.join(' ') : 'none';
    ctx.drawImage(img, -w / 2, -h / 2);
    ctx.restore();

    // Sharpen matrix pass if enabled
    if (state.sharpen) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      const w2 = canvas.width;
      const h2 = canvas.height;
      const kat = [0, -1, 0, -1, 5, -1, 0, -1, 0];
      const copy = new Uint8ClampedArray(data);
      for (let y = 1; y < h2 - 1; y++) {
        for (let x = 1; x < w2 - 1; x++) {
          let r = 0, g = 0, b = 0;
          let kIdx = 0;
          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              const idx = ((y + ky) * w2 + (x + kx)) * 4;
              const weight = kat[kIdx++];
              r += copy[idx] * weight;
              g += copy[idx + 1] * weight;
              b += copy[idx + 2] * weight;
            }
          }
          const idx = (y * w2 + x) * 4;
          data[idx] = Math.min(255, Math.max(0, r));
          data[idx + 1] = Math.min(255, Math.max(0, g));
          data[idx + 2] = Math.min(255, Math.max(0, b));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    // Vignette radial gradient overlay
    if (state.vignette) {
      const gradient = ctx.createRadialGradient(
        canvas.width / 2,
        canvas.height / 2,
        Math.min(canvas.width, canvas.height) * 0.3,
        canvas.width / 2,
        canvas.height / 2,
        Math.max(canvas.width, canvas.height) * 0.75
      );
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    canvas.toBlob((blob) => {
      if (!blob) {
        setProcessing(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      setOutputUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setOutputSize(blob.size);
      setProcessing(false);
    }, 'image/webp', 0.92);
  }, [sourceUrl, state]);

  const handleDownload = () => {
    if (!outputUrl) return;
    const link = document.createElement('a');
    link.href = outputUrl;
    link.download = `${fileName}-edited.webp`;
    link.click();
  };

  return (
    <div className="space-y-6">
      {!sourceUrl ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <ImageIcon className="w-10 h-10 mx-auto text-slate-400" />
          <div className="mt-4 space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Professional Image Editor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Advanced color grading, filters, vignette, sharpening, rotation, and export.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Open Image</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Sidebar */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['adjust', 'filters', 'transform'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                      activeTab === tab
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyIdx <= 0}
                  aria-label="Undo"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                >
                  <Undo className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyIdx >= history.length - 1}
                  aria-label="Redo"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                >
                  <Redo className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeTab === 'adjust' && (
              <div className="space-y-4">
                {[
                  { label: 'Brightness', key: 'brightness', min: 0, max: 200, unit: '%' },
                  { label: 'Contrast', key: 'contrast', min: 0, max: 200, unit: '%' },
                  { label: 'Saturation', key: 'saturation', min: 0, max: 200, unit: '%' },
                  { label: 'Sepia', key: 'sepia', min: 0, max: 100, unit: '%' },
                  { label: 'Grayscale', key: 'grayscale', min: 0, max: 100, unit: '%' },
                  { label: 'Hue Rotate', key: 'hue', min: -180, max: 180, unit: '°' },
                  { label: 'Blur', key: 'blur', min: 0, max: 20, unit: 'px' },
                ].map((slider) => {
                  const val = Number(state[slider.key as keyof HistoryState]);
                  return (
                    <div key={slider.key} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                        <span>{slider.label}</span>
                        <span className="font-mono tabular-nums">{val}{slider.unit}</span>
                      </div>
                      <input
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={val}
                        onChange={(e) => updateState({ [slider.key]: Number(e.target.value) })}
                        onMouseUp={() => commitState(state)}
                        onTouchEnd={() => commitState(state)}
                        className="w-full accent-indigo-600 cursor-pointer"
                      />
                    </div>
                  );
                })}

                <div className="pt-2 flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.sharpen}
                      onChange={(e) => {
                        const next = { ...state, sharpen: e.target.checked };
                        setState(next);
                        commitState(next);
                      }}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Sharpen filter</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.vignette}
                      onChange={(e) => {
                        const next = { ...state, vignette: e.target.checked };
                        setState(next);
                        commitState(next);
                      }}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Cinematic Vignette</span>
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'filters' && (
              <div className="grid grid-cols-2 gap-3">
                {FILTERS.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    onClick={() => {
                      const next = { ...DEFAULT_STATE, ...f.state };
                      setState(next);
                      commitState(next);
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left hover:border-indigo-500 cursor-pointer space-y-1"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {f.name}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'transform' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...state, rotation: (state.rotation + 90) % 360 };
                      setState(next);
                      commitState(next);
                    }}
                    className="inline-flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>Rotate 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...state, flipH: !state.flipH };
                      setState(next);
                      commitState(next);
                    }}
                    className="inline-flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FlipHorizontal className="w-4 h-4" />
                    <span>Flip Horizontal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...state, flipV: !state.flipV };
                      setState(next);
                      commitState(next);
                    }}
                    className="inline-flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FlipVertical className="w-4 h-4" />
                    <span>Flip Vertical</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setState(DEFAULT_STATE);
                      commitState(DEFAULT_STATE);
                    }}
                    className="inline-flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Sliders className="w-4 h-4" />
                    <span>Reset All</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={!outputUrl || processing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Edited Image</span>
            </button>
          </div>

          {/* Canvas Preview */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Preview</span>
              <span className="font-mono tabular-nums">{(outputSize / 1024).toFixed(1)} KB</span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[400px]">
              {outputUrl ? (
                <img
                  src={outputUrl}
                  alt="Edited preview"
                  className="max-h-[450px] w-auto object-contain rounded"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <p className="text-xs text-slate-500">Processing...</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
