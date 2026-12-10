import { jsPDF } from 'jspdf';
import { ArrowDown, ArrowUp, Download, FileImage, Loader2, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';

interface PageImage {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
}

type PageSize = 'a4' | 'letter' | 'fit';
type Orientation = 'portrait' | 'landscape';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function renderToJpegDataUrl(img: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.92);
}

export function PdfBuilderTool() {
  const [pages, setPages] = useState<PageImage[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [marginMm, setMarginMm] = useState<number>(10);
  const [filename, setFilename] = useState<string>('images-bundle');
  const [building, setBuilding] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      pages.forEach((p) => URL.revokeObjectURL(p.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = async (fileList: FileList | File[]) => {
    const valid = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    const loaded: PageImage[] = [];
    for (const file of valid) {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          url,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      } catch {
        URL.revokeObjectURL(url);
      }
    }
    setPages((prev) => [...prev, ...loaded]);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) void addFiles(e.dataTransfer.files);
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((p) => p.id !== id);
    });
  };

  const clearAll = () => {
    pages.forEach((p) => URL.revokeObjectURL(p.url));
    setPages([]);
  };

  const handleGeneratePdf = async () => {
    if (pages.length === 0 || building) return;
    setBuilding(true);
    try {
      let pdf: jsPDF | null = null;

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const img = await loadImageElement(page.url);
        const jpegData = renderToJpegDataUrl(img);

        if (pageSize === 'fit') {
          const pxToMm = 25.4 / 96;
          const wMm = Math.max(20, page.width * pxToMm);
          const hMm = Math.max(20, page.height * pxToMm);
          const orient: Orientation = wMm > hMm ? 'landscape' : 'portrait';
          if (!pdf) {
            pdf = new jsPDF({ orientation: orient, unit: 'mm', format: [wMm, hMm] });
          } else {
            pdf.addPage([wMm, hMm], orient);
          }
          pdf.addImage(jpegData, 'JPEG', 0, 0, wMm, hMm);
        } else {
          if (!pdf) {
            pdf = new jsPDF({ orientation, unit: 'mm', format: pageSize });
          } else {
            pdf.addPage(pageSize, orientation);
          }
          const pageW = pdf.internal.pageSize.getWidth();
          const pageH = pdf.internal.pageSize.getHeight();
          const maxW = Math.max(10, pageW - marginMm * 2);
          const maxH = Math.max(10, pageH - marginMm * 2);
          const ratio = Math.min(maxW / page.width, maxH / page.height);
          const drawW = page.width * ratio;
          const drawH = page.height * ratio;
          const x = (pageW - drawW) / 2;
          const y = (pageH - drawH) / 2;
          pdf.addImage(jpegData, 'JPEG', x, y, drawW, drawH);
        }
      }

      if (pdf) {
        const safeName = (filename.trim() || 'images-bundle').replace(/\.pdf$/i, '');
        pdf.save(`${safeName}.pdf`);
      }
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Pages List & Upload */}
      <div className="lg:col-span-8 space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <FileImage className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            Drop images here to add PDF pages
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select multiple PNG, JPG, or WebP images. Everything runs locally in your browser.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Add Images</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileInput}
            className="hidden"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pages ({pages.length})
            </h2>
            {pages.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          {pages.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              Added images will appear here so you can reorder pages before exporting.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
              {pages.map((p, idx) => (
                <li key={p.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-slate-400 w-6">
                      {idx + 1}.
                    </span>
                    <img
                      src={p.url}
                      alt={p.name}
                      className="w-12 h-12 rounded border border-slate-200 dark:border-slate-700 object-cover shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {p.width} × {p.height} px
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => movePage(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move page up"
                      className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePage(idx, 1)}
                      disabled={idx === pages.length - 1}
                      aria-label="Move page down"
                      className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePage(p.id)}
                      aria-label={`Remove ${p.name}`}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* PDF Export Settings */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          PDF Layout & Export
        </h2>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="pdf-size" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Page Size
            </label>
            <select
              id="pdf-size"
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as PageSize)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">US Letter (8.5 × 11 in)</option>
              <option value="fit">Fit to Each Image</option>
            </select>
          </div>

          {pageSize !== 'fit' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Orientation
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['portrait', 'landscape'] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setOrientation(o)}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        orientation === o
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="pdf-margin" className="font-medium text-slate-700 dark:text-slate-300">
                    Page Margin
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">{marginMm} mm</span>
                </div>
                <input
                  id="pdf-margin"
                  type="range"
                  min={0}
                  max={25}
                  step={5}
                  value={marginMm}
                  onChange={(e) => setMarginMm(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <label htmlFor="pdf-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
              File Name
            </label>
            <input
              id="pdf-name"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="images-bundle"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleGeneratePdf}
          disabled={pages.length === 0 || building}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          <span>{building ? 'Building PDF...' : `Download PDF (${pages.length} ${pages.length === 1 ? 'page' : 'pages'})`}</span>
        </button>
      </div>
    </div>
  );
}
