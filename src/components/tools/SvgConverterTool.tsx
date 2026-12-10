import { Download, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { CopyButton } from '../CopyButton';

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
  <rect x="10" y="10" width="100" height="100" rx="22" fill="#4F46E5"/>
  <circle cx="60" cy="60" r="28" stroke="#FFFFFF" stroke-width="8"/>
  <path d="M60 32v56M32 60h56" stroke="#C7D2FE" stroke-width="6" stroke-linecap="round"/>
</svg>`;

export function SvgConverterTool() {
  const [svgCode, setSvgCode] = useState(SAMPLE_SVG);
  const [previewBg, setPreviewBg] = useState<'checker' | 'light' | 'dark'>('checker');
  const [exportSize, setExportSize] = useState<256 | 512 | 1024>(512);
  const [overrideColor, setOverrideColor] = useState('#4F46E5');
  const [blobUrl, setBlobUrl] = useState('');
  const [error, setError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isValidSvg = useMemo(() => {
    const trimmed = svgCode.trim();
    return trimmed.startsWith('<svg') && trimmed.includes('</svg>');
  }, [svgCode]);

  useEffect(() => {
    if (!isValidSvg) {
      setBlobUrl('');
      setError('Enter valid <svg>...</svg> markup to preview.');
      return;
    }
    setError('');
    const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [svgCode, isValidSvg]);

  const dataUri = useMemo(() => {
    if (!isValidSvg) return '';
    return `data:image/svg+xml;utf8,${encodeURIComponent(svgCode.trim())}`;
  }, [svgCode, isValidSvg]);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSvgCode(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyColorOverride = () => {
    setSvgCode((prev) =>
      prev.replace(/(fill|stroke)="(?!none|transparent)([^"]+)"/gi, `$1="${overrideColor}"`)
    );
  };

  const downloadSvg = () => {
    if (!isValidSvg) return;
    const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'graphic.svg';
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = () => {
    if (!blobUrl) return;
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = exportSize;
      canvas.height = exportSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
      let drawW = exportSize;
      let drawH = exportSize;
      if (aspect > 1) drawH = exportSize / aspect;
      else drawW = exportSize * aspect;

      const x = (exportSize - drawW) / 2;
      const y = (exportSize - drawH) / 2;
      ctx.drawImage(img, x, y, drawW, drawH);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const url = URL.createObjectURL(pngBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `graphic-${exportSize}px.png`;
        link.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    img.src = blobUrl;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* SVG Code Input */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            SVG Markup
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Open .svg</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".svg,image/svg+xml"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setSvgCode(SAMPLE_SVG)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              Sample
            </button>
            <CopyButton text={svgCode} label="Copy SVG" variant="subtle" />
          </div>
        </div>

        <textarea
          rows={13}
          value={svgCode}
          onChange={(e) => setSvgCode(e.target.value)}
          spellCheck={false}
          aria-label="SVG markup editor"
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
        />

        {/* Quick Recolor */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>Recolor fills/strokes:</span>
            <input
              type="color"
              value={overrideColor}
              onChange={(e) => setOverrideColor(e.target.value.toUpperCase())}
              aria-label="Recolor SVG picker"
              className="h-8 w-10 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5"
            />
            <button
              type="button"
              onClick={applyColorOverride}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Apply Color
            </button>
          </div>

          <CopyButton text={dataUri} label="Copy Data URI" variant="subtle" disabled={!dataUri} />
        </div>
      </div>

      {/* Preview & Export */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Preview
          </h2>
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'checker', label: 'Grid' },
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
              ] as const
            ).map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setPreviewBg(bg.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  previewBg === bg.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {bg.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`rounded-xl border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center min-h-[260px] ${
            previewBg === 'light'
              ? 'bg-white'
              : previewBg === 'dark'
                ? 'bg-slate-950'
                : 'bg-slate-100 dark:bg-slate-800/60'
          }`}
        >
          {error ? (
            <p className="text-xs text-rose-600 dark:text-rose-400 text-center">{error}</p>
          ) : blobUrl ? (
            <img
              src={blobUrl}
              alt="SVG preview"
              className="w-48 h-48 object-contain"
              referrerPolicy="no-referrer"
            />
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="svg-png-size" className="text-slate-600 dark:text-slate-400">
              PNG Export Size
            </label>
            <select
              id="svg-png-size"
              value={exportSize}
              onChange={(e) => setExportSize(Number(e.target.value) as 256 | 512 | 1024)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
            >
              <option value={256}>256 × 256 px</option>
              <option value={512}>512 × 512 px</option>
              <option value={1024}>1024 × 1024 px</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={downloadPng}
              disabled={!isValidSvg}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export PNG</span>
            </button>
            <button
              type="button"
              onClick={downloadSvg}
              disabled={!isValidSvg}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download SVG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
