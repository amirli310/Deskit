import {
  Download,
  Gauge,
  Image as ImageIcon,
  Loader2,
  Lock,
  Unlock,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderToBlob(
  img: HTMLImageElement,
  width: number,
  height: number,
  format: OutputFormat,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }
    if (format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    canvas.toBlob(
      (blob) => resolve(blob),
      format,
      format === 'image/png' ? undefined : quality / 100
    );
  });
}

export function ImageResizerTool() {
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('image');
  const [origSize, setOrigSize] = useState<number>(0);
  const [origWidth, setOrigWidth] = useState<number>(0);
  const [origHeight, setOrigHeight] = useState<number>(0);

  const [targetWidth, setTargetWidth] = useState<number>(0);
  const [targetHeight, setTargetHeight] = useState<number>(0);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [format, setFormat] = useState<OutputFormat>('image/webp');
  const [quality, setQuality] = useState<number>(80);

  // Target size compressor state
  const [targetKbInput, setTargetKbInput] = useState<string>('200');
  const [compressingTarget, setCompressingTarget] = useState<boolean>(false);
  const [targetStatus, setTargetStatus] = useState<string>('');

  const [previewMode, setPreviewMode] = useState<'output' | 'compare'>('output');
  const [outputUrl, setOutputUrl] = useState<string>('');
  const [outputSize, setOutputSize] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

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
      setFileName(file.name.replace(/\.[^.]+$/, '') || 'image');
      setOrigSize(file.size);
      setOrigWidth(img.naturalWidth);
      setOrigHeight(img.naturalHeight);
      setTargetWidth(img.naturalWidth);
      setTargetHeight(img.naturalHeight);
      setTargetStatus('');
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

  const handleWidthChange = (val: number) => {
    const w = Math.max(1, Math.min(8000, val || 1));
    setTargetWidth(w);
    setTargetStatus('');
    if (lockAspect && origWidth > 0 && origHeight > 0) {
      setTargetHeight(Math.max(1, Math.round((w * origHeight) / origWidth)));
    }
  };

  const handleHeightChange = (val: number) => {
    const h = Math.max(1, Math.min(8000, val || 1));
    setTargetHeight(h);
    setTargetStatus('');
    if (lockAspect && origWidth > 0 && origHeight > 0) {
      setTargetWidth(Math.max(1, Math.round((h * origWidth) / origHeight)));
    }
  };

  const applyScale = (pct: number) => {
    if (!origWidth || !origHeight) return;
    setTargetStatus('');
    setTargetWidth(Math.max(1, Math.round((origWidth * pct) / 100)));
    setTargetHeight(Math.max(1, Math.round((origHeight * pct) / 100)));
  };

  // Re-render compressed output whenever dimensions, format, or quality change
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !sourceUrl || targetWidth <= 0 || targetHeight <= 0) return;

    let cancelled = false;
    void renderToBlob(img, targetWidth, targetHeight, format, quality).then((blob) => {
      if (!blob || cancelled) return;
      const nextUrl = URL.createObjectURL(blob);
      setOutputUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setOutputSize(blob.size);
    });

    return () => {
      cancelled = true;
    };
  }, [sourceUrl, targetWidth, targetHeight, format, quality]);

  const handleCompressToTarget = async (customKb?: number) => {
    const img = imgRef.current;
    const kb = customKb ?? parseFloat(targetKbInput);
    if (!img || !Number.isFinite(kb) || kb <= 5) {
      setTargetStatus('Enter a target size above 5 KB.');
      return;
    }

    const activeFormat: OutputFormat = format === 'image/png' ? 'image/webp' : format;
    if (format === 'image/png') {
      setFormat('image/webp');
    }

    setCompressingTarget(true);
    setTargetStatus('');
    const maxBytes = kb * 1024;

    try {
      let bestQuality = 80;
      let bestBlob: Blob | null = null;
      let w = targetWidth || origWidth;
      let h = targetHeight || origHeight;

      // Binary search quality first (5% to 98%)
      let lo = 5;
      let hi = 98;
      for (let step = 0; step < 7; step++) {
        const mid = Math.round((lo + hi) / 2);
        const blob = await renderToBlob(img, w, h, activeFormat, mid);
        if (!blob) break;
        if (blob.size <= maxBytes) {
          bestQuality = mid;
          bestBlob = blob;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      // If even quality 5% is larger than target, gradually scale down dimensions
      if (!bestBlob) {
        bestQuality = 55;
        for (let scale = 0.85; scale >= 0.2; scale -= 0.15) {
          const sw = Math.max(32, Math.round(w * scale));
          const sh = Math.max(32, Math.round(h * scale));
          const blob = await renderToBlob(img, sw, sh, activeFormat, bestQuality);
          if (blob && blob.size <= maxBytes) {
            w = sw;
            h = sh;
            bestBlob = blob;
            break;
          }
          if (blob && (!bestBlob || blob.size < bestBlob.size)) {
            w = sw;
            h = sh;
            bestBlob = blob;
          }
        }
      }

      setTargetWidth(w);
      setTargetHeight(h);
      setQuality(bestQuality);

      if (bestBlob) {
        setTargetStatus(
          bestBlob.size <= maxBytes
            ? `Compressed to ${formatBytes(bestBlob.size)} at ${bestQuality}% quality.`
            : `Closest size reached: ${formatBytes(bestBlob.size)}.`
        );
      }
    } finally {
      setCompressingTarget(false);
    }
  };

  const ext = format === 'image/png' ? 'png' : format === 'image/jpeg' ? 'jpg' : 'webp';

  const handleDownload = () => {
    if (!outputUrl) return;
    const link = document.createElement('a');
    link.href = outputUrl;
    link.download = `${fileName}-${targetWidth}x${targetHeight}.${ext}`;
    link.click();
  };

  const diffBytes = origSize - outputSize;
  const savingsPct = origSize > 0 && outputSize > 0 ? Math.round((diffBytes / origSize) * 100) : 0;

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
              ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <ImageIcon className="w-10 h-10 mx-auto text-slate-400 dark:text-slate-500" />
          <div className="mt-4 space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Drop an image here or choose a file
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Resize dimensions, compress file size to a target KB, and convert PNG, JPG, or WebP locally.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Select Image</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Resize & Compress
              </h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Choose another
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                onChange={handleFileInput}
                className="hidden"
              />
            </div>

            {/* Dimensions */}
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
                <div className="space-y-1">
                  <label htmlFor="img-w" className="text-xs text-slate-600 dark:text-slate-400">
                    Width (px)
                  </label>
                  <input
                    id="img-w"
                    type="number"
                    min={1}
                    max={8000}
                    value={targetWidth}
                    onChange={(e) => handleWidthChange(parseInt(e.target.value, 10))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setLockAspect((v) => !v)}
                  aria-label={lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    lockAspect
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {lockAspect ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                </button>

                <div className="space-y-1">
                  <label htmlFor="img-h" className="text-xs text-slate-600 dark:text-slate-400">
                    Height (px)
                  </label>
                  <input
                    id="img-h"
                    type="number"
                    min={1}
                    max={8000}
                    value={targetHeight}
                    onChange={(e) => handleHeightChange(parseInt(e.target.value, 10))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { pct: 25, label: '25%' },
                  { pct: 50, label: '50%' },
                  { pct: 75, label: '75%' },
                  { pct: 100, label: '100% (Original)' },
                ].map((item) => (
                  <button
                    key={item.pct}
                    type="button"
                    onClick={() => applyScale(item.pct)}
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Format & Compression */}
            <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Output Format
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { id: 'image/webp', label: 'WebP' },
                      { id: 'image/jpeg', label: 'JPG' },
                      { id: 'image/png', label: 'PNG' },
                    ] as const
                  ).map((fmtOpt) => (
                    <button
                      key={fmtOpt.id}
                      type="button"
                      onClick={() => {
                        setFormat(fmtOpt.id);
                        setTargetStatus('');
                      }}
                      className={`py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        format === fmtOpt.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {fmtOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              {format !== 'image/png' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="img-quality" className="text-slate-700 dark:text-slate-300">
                        Compressor Quality
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {quality}%
                      </span>
                    </div>
                    <input
                      id="img-quality"
                      type="range"
                      min={5}
                      max={100}
                      value={quality}
                      onChange={(e) => {
                        setQuality(Number(e.target.value));
                        setTargetStatus('');
                      }}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: 'Max', q: 92 },
                      { label: 'Balanced', q: 80 },
                      { label: 'Web', q: 65 },
                      { label: 'Small', q: 45 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setQuality(preset.q);
                          setTargetStatus('');
                        }}
                        className={`py-1.5 text-xs rounded-lg border cursor-pointer ${
                          quality === preset.q
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  PNG is lossless. Switch to WebP or JPG for adjustable lossy compression.
                </p>
              )}

              {/* Target Size Compressor */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                  <Gauge className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Target File Size Compressor (KB)</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    value={targetKbInput}
                    onChange={(e) => setTargetKbInput(e.target.value)}
                    aria-label="Target file size in KB"
                    className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">KB</span>
                  <button
                    type="button"
                    onClick={() => void handleCompressToTarget()}
                    disabled={compressingTarget}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {compressingTarget && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Compress</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[50, 100, 250, 500].map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => {
                        setTargetKbInput(String(kb));
                        void handleCompressToTarget(kb);
                      }}
                      className="px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-500/60 cursor-pointer"
                    >
                      &le; {kb} KB
                    </button>
                  ))}
                </div>
                {targetStatus && (
                  <p className="text-xs text-indigo-600 dark:text-indigo-400">{targetStatus}</p>
                )}
              </div>
            </div>

            {/* Stats */}
            <dl className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Original</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {origWidth} × {origHeight} px · {formatBytes(origSize)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Compressed Output</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {targetWidth} × {targetHeight} px · {formatBytes(outputSize)}
                  {savingsPct > 0 && (
                    <span className="ml-1.5 text-emerald-600 dark:text-emerald-400">
                      (−{savingsPct}%)
                    </span>
                  )}
                  {savingsPct < 0 && (
                    <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                      (+{Math.abs(savingsPct)}%)
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!outputUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download {ext.toUpperCase()}</span>
            </button>
          </div>

          {/* Preview */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Preview
              </h2>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewMode('output')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    previewMode === 'output'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Compressed
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('compare')}
                  className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    previewMode === 'compare'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Compare
                </button>
              </div>
            </div>

            {previewMode === 'output' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[340px]">
                {outputUrl ? (
                  <img
                    src={outputUrl}
                    alt="Compressed image preview"
                    className="max-h-[420px] w-auto object-contain rounded"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Rendering preview...</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Original</span>
                    <span className="font-mono tabular-nums">{formatBytes(origSize)}</span>
                  </div>
                  <div className="flex items-center justify-center min-h-[260px]">
                    <img
                      src={sourceUrl}
                      alt="Original image"
                      className="max-h-[320px] w-auto object-contain rounded"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Compressed ({ext.toUpperCase()})</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatBytes(outputSize)}
                    </span>
                  </div>
                  <div className="flex items-center justify-center min-h-[260px]">
                    {outputUrl && (
                      <img
                        src={outputUrl}
                        alt="Compressed image"
                        className="max-h-[320px] w-auto object-contain rounded"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
