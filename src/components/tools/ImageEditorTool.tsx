import {
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

type CropRatio = 'original' | '1:1' | '16:9' | '4:3' | '3:4';
type ExportFmt = 'image/png' | 'image/jpeg' | 'image/webp';

interface Adjustments {
  brightness: number;
  contrast: number;
  saturate: number;
  grayscale: number;
  sepia: number;
  blur: number;
  hue: number;
}

const DEFAULT_ADJ: Adjustments = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  sepia: 0,
  blur: 0,
  hue: 0,
};

const FILTER_PRESETS: { name: string; adj: Adjustments }[] = [
  { name: 'Normal', adj: DEFAULT_ADJ },
  { name: 'Vivid', adj: { ...DEFAULT_ADJ, contrast: 112, saturate: 135 } },
  { name: 'Noir', adj: { ...DEFAULT_ADJ, contrast: 120, grayscale: 100 } },
  { name: 'Vintage', adj: { ...DEFAULT_ADJ, brightness: 105, contrast: 95, saturate: 85, sepia: 45 } },
  { name: 'Crisp', adj: { ...DEFAULT_ADJ, brightness: 103, contrast: 115, saturate: 108 } },
];

export function ImageEditorTool() {
  const [sourceUrl, setSourceUrl] = useState('');
  const [fileName, setFileName] = useState('edited-image');
  const [adj, setAdj] = useState<Adjustments>(DEFAULT_ADJ);
  const [rotation, setRotation] = useState<number>(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState<boolean>(false);
  const [flipV, setFlipV] = useState<boolean>(false);
  const [cropRatio, setCropRatio] = useState<CropRatio>('original');
  const [format, setFormat] = useState<ExportFmt>('image/png');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [outputDims, setOutputDims] = useState({ w: 0, h: 0 });

  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const drawCanvas = useCallback(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    const swapped = rotation % 180 !== 0;
    const baseW = swapped ? img.naturalHeight : img.naturalWidth;
    const baseH = swapped ? img.naturalWidth : img.naturalHeight;

    // Compute centered crop dimensions
    let cropW = baseW;
    let cropH = baseH;
    if (cropRatio !== 'original') {
      const [rw, rh] = cropRatio.split(':').map(Number);
      const targetRatio = rw / rh;
      const currentRatio = baseW / baseH;
      if (currentRatio > targetRatio) {
        cropW = Math.round(baseH * targetRatio);
      } else {
        cropH = Math.round(baseW / targetRatio);
      }
    }

    canvas.width = cropW;
    canvas.height = cropH;
    setOutputDims({ w: cropW, h: cropH });

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, cropW, cropH);
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cropW, cropH);
    }

    ctx.save();
    ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturate}%) grayscale(${adj.grayscale}%) sepia(${adj.sepia}%) blur(${adj.blur}px) hue-rotate(${adj.hue}deg)`;
    ctx.translate(cropW / 2, cropH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();
  }, [adj, rotation, flipH, flipV, cropRatio, format]);

  useEffect(() => {
    if (sourceUrl) drawCanvas();
  }, [sourceUrl, drawCanvas]);

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setFileName(file.name.replace(/\.[^.]+$/, '') || 'edited-image');
      setAdj(DEFAULT_ADJ);
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setCropRatio('original');
    };
    img.src = url;
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  };

  const resetAll = () => {
    setAdj(DEFAULT_ADJ);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setCropRatio('original');
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${fileName}-edited.${ext}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      format,
      format === 'image/png' ? undefined : 0.92
    );
  };

  return (
    <div className="space-y-6">
      {!sourceUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-12 text-center transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <ImageIcon className="w-10 h-10 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="mt-4 space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Drop an image to edit
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rotate, flip, crop, and adjust colors or filters locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Choose Image</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Canvas Viewport */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {outputDims.w} × {outputDims.h} px
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Open another
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileInput}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[380px] overflow-hidden">
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[460px] object-contain rounded shadow-xs"
              />
            </div>

            {/* Transform Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 270) % 360)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Rotate L</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate R</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    flipH
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    flipV
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>Flip V</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <Crop className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Aspect ratio crop"
                  value={cropRatio}
                  onChange={(e) => setCropRatio(e.target.value as CropRatio)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="original">Original Ratio</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="4:3">4:3 Standard</option>
                  <option value="3:4">3:4 Portrait</option>
                </select>
              </div>
            </div>
          </div>

          {/* Adjustments & Export */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Filter Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FILTER_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setAdj(p.adj)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500/60 cursor-pointer"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              {(
                [
                  { key: 'brightness', label: 'Brightness', min: 40, max: 180, unit: '%' },
                  { key: 'contrast', label: 'Contrast', min: 40, max: 180, unit: '%' },
                  { key: 'saturate', label: 'Saturation', min: 0, max: 200, unit: '%' },
                  { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                  { key: 'hue', label: 'Hue Shift', min: 0, max: 360, unit: '°' },
                  { key: 'blur', label: 'Blur', min: 0, max: 12, unit: 'px' },
                ] as const
              ).map((slider) => (
                <div key={slider.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`adj-${slider.key}`} className="text-slate-700 dark:text-slate-300">
                      {slider.label}
                    </label>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {adj[slider.key]}{slider.unit}
                    </span>
                  </div>
                  <input
                    id={`adj-${slider.key}`}
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    value={adj[slider.key]}
                    onChange={(e) =>
                      setAdj((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
              <select
                aria-label="Export format"
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFmt)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP</option>
              </select>
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
