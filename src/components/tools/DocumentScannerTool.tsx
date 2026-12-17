import {
  Camera,
  CameraOff,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  RefreshCw,
  ScanLine,
  Square,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  DEFAULT_OPENROUTER_MODEL,
  LS_OPENROUTER_KEY,
  LS_OPENROUTER_VISION_MODEL,
  fetchAllOpenRouterModels,
  readCachedModels,
  streamOpenRouterChat,
  type OpenRouterModel,
} from '../../lib/openrouter';
import { CopyButton } from '../CopyButton';
import { OpenRouterModelPicker } from '../OpenRouterModelPicker';

type ScanFilter = 'magic' | 'grayscale' | 'bw' | 'sharpen';

export function DocumentScannerTool() {
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('document');
  const [filterMode, setFilterMode] = useState<ScanFilter>('magic');
  const [contrast, setContrast] = useState<number>(120);
  const [brightness, setBrightness] = useState<number>(105);

  const [outputUrl, setOutputUrl] = useState<string>('');
  const [extractedText, setExtractedText] = useState<string>('');
  const [extracting, setExtracting] = useState<boolean>(false);
  const [ocrError, setOcrError] = useState<string>('');

  // Shared local OpenRouter credentials + selectable model catalog
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);
  const [showKeyText, setShowKeyText] = useState<boolean>(false);
  const [visionModel, setVisionModel] = useState<string>(
    () => localStorage.getItem(LS_OPENROUTER_VISION_MODEL) || DEFAULT_OPENROUTER_MODEL
  );
  const [models, setModels] = useState<OpenRouterModel[]>(() => readCachedModels());
  const [refreshingModels, setRefreshingModels] = useState<boolean>(false);

  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const outputBlobRef = useRef<Blob | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    fetchAllOpenRouterModels(false)
      .then(setModels)
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_KEY, apiKey);
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_VISION_MODEL, visionModel);
  }, [visionModel]);

  useEffect(() => {
    return () => {
      stopCamera();
      ocrAbortRef.current?.abort();
    };
  }, [stopCamera]);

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

  const handleRefreshCatalog = async () => {
    setRefreshingModels(true);
    try {
      setModels(await fetchAllOpenRouterModels(true));
    } catch {
      // keep cached models
    } finally {
      setRefreshingModels(false);
    }
  };

  const loadImageUrl = useCallback((url: string, nextName: string) => {
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setFileName(nextName);
      setExtractedText('');
      setOcrError('');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setCameraError('Could not load captured or selected image.');
    };
    img.src = url;
  }, []);

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    stopCamera();
    setCameraError('');
    const url = URL.createObjectURL(file);
    loadImageUrl(url, file.name.replace(/\.[^.]+$/, '') || 'document');
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
    e.target.value = '';
  };

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera capture is not supported in this browser or context.');
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);

        requestAnimationFrame(() => {
          const video = videoRef.current;
          if (!video) return;
          video.srcObject = stream;
          void video.play();
        });
      } catch {
        setCameraError('Camera access was denied or no camera was found on this device.');
        stopCamera();
      }
    },
    [facingMode, stopCamera]
  );

  const handleToggleFacingMode = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera frame is still initializing. Please try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        stopCamera();
        loadImageUrl(url, `scan-${timestamp}`);
      },
      'image/jpeg',
      0.95
    );
  };

  // Process document filter on canvas
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !sourceUrl) return;

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const f = contrast / 100;
    const b = brightness - 100;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let bVal = data[i + 2];

      if (filterMode === 'grayscale' || filterMode === 'magic' || filterMode === 'bw') {
        const gray = 0.299 * r + 0.587 * g + 0.114 * bVal;
        r = g = bVal = gray;
      }

      r = f * (r - 128) + 128 + b;
      g = f * (g - 128) + 128 + b;
      bVal = f * (bVal - 128) + 128 + b;

      if (filterMode === 'bw') {
        const avg = (r + g + bVal) / 3;
        const v = avg > 140 ? 255 : 0;
        r = g = bVal = v;
      } else if (filterMode === 'magic') {
        const avg = (r + g + bVal) / 3;
        const v = avg > 165 ? 255 : Math.max(0, avg - 25);
        r = g = bVal = v;
      }

      data[i] = Math.min(255, Math.max(0, r));
      data[i + 1] = Math.min(255, Math.max(0, g));
      data[i + 2] = Math.min(255, Math.max(0, bVal));
    }

    ctx.putImageData(imgData, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        outputBlobRef.current = blob;
        const url = URL.createObjectURL(blob);
        setOutputUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      },
      'image/jpeg',
      0.92
    );
  }, [sourceUrl, filterMode, contrast, brightness]);

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  const handleAiOcr = async () => {
    setOcrError('');
    if (!apiKey.trim()) {
      setShowKeyInput(true);
      setOcrError('Enter your OpenRouter API key below to run AI OCR on this scan.');
      return;
    }

    const blob = outputBlobRef.current;
    if (!blob) {
      setOcrError('Scanned image is still processing.');
      return;
    }

    setExtracting(true);
    setExtractedText('');
    const controller = new AbortController();
    ocrAbortRef.current = controller;

    try {
      const imageDataUrl = await blobToDataUrl(blob);
      const text = await streamOpenRouterChat({
        apiKey,
        model: visionModel,
        temperature: 0.1,
        signal: controller.signal,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extract all readable text from this scanned document image accurately. Preserve headings, paragraphs, lists, and tables as clean plain text or Markdown without adding extra commentary.',
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
        onToken: (partial) => setExtractedText(partial),
      });
      setExtractedText(text);
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setOcrError(e instanceof Error ? e.message : 'OCR request failed.');
    } finally {
      ocrAbortRef.current = null;
      setExtracting(false);
    }
  };

  const handleStopOcr = () => {
    ocrAbortRef.current?.abort();
    setExtracting(false);
  };

  const handleDownloadOcrText = () => {
    if (!extractedText) return;
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}-ocr.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownload = () => {
    if (!outputUrl) return;
    const link = document.createElement('a');
    link.href = outputUrl;
    link.download = `${fileName}-scanned.jpg`;
    link.click();
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInput}
        className="hidden"
      />

      {cameraError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
        >
          {cameraError}
        </div>
      )}

      {cameraActive ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Live Camera Scanner
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Align your document inside the frame and capture a crisp scan locally.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFacingMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{facingMode === 'environment' ? 'Rear Camera' : 'Front Camera'}</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center min-h-[360px] max-h-[540px]">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full max-h-[540px] object-contain"
            />
            <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-dashed border-white/60 rounded-lg" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleCapturePhoto}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Document</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Image Instead</span>
            </button>
          </div>
        </div>
      ) : !sourceUrl ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 sm:p-12 text-center">
          <ScanLine className="w-10 h-10 mx-auto text-slate-400" />
          <div className="mt-4 space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Document Scanner & AI OCR
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Capture paper documents directly from your camera or upload photos of receipts and notes to apply high-contrast scan filters and extract text via your OpenRouter key.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Scan with Camera</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Open Document Image</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Scanner Filters
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Use Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Change image
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'magic', label: 'Magic Color' },
                { id: 'grayscale', label: 'Grayscale' },
                { id: 'bw', label: 'B&W Threshold' },
                { id: 'sharpen', label: 'High Contrast' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setFilterMode(mode.id as ScanFilter)}
                  className={`py-2 px-3 text-xs font-medium rounded-xl border cursor-pointer ${
                    filterMode === mode.id
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="space-y-4 pt-2">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums">{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={200}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums">{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={150}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>

            {/* OpenRouter AI Vision OCR */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  OpenRouter Vision OCR
                </span>
                <button
                  type="button"
                  onClick={() => setShowKeyInput((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{apiKey.trim() ? 'API Key Saved' : 'Set API Key'}</span>
                </button>
              </div>

              {(showKeyInput || !apiKey.trim()) && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type={showKeyText ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(e) => {
                        setApiKey(e.target.value);
                        setOcrError('');
                      }}
                      placeholder="sk-or-v1-... (saved locally)"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKeyText((v) => !v)}
                      aria-label={showKeyText ? 'Hide key' : 'Show key'}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showKeyText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Shared locally with AI Assistant</span>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Get free key
                    </a>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  OCR Model (All OpenRouter models selectable)
                </span>
                <OpenRouterModelPicker
                  models={models}
                  selectedModelId={visionModel}
                  onSelectModel={setVisionModel}
                  onRefreshCatalog={() => void handleRefreshCatalog()}
                  refreshing={refreshingModels}
                  defaultFilter="vision"
                  compact
                />
              </div>

              {extracting ? (
                <button
                  type="button"
                  onClick={handleStopOcr}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop OCR Extraction</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleAiOcr()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Extract Text with AI Vision OCR</span>
                </button>
              )}

              {ocrError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{ocrError}</p>
              )}

              {extractedText && (
                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Extracted Text</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadOcrText}
                        className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        .txt
                      </button>
                      <CopyButton text={extractedText} label="Copy OCR" variant="subtle" />
                    </div>
                  </div>
                  <textarea
                    value={extractedText}
                    onChange={(e) => setExtractedText(e.target.value)}
                    rows={6}
                    className="w-full text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-slate-700 dark:text-slate-300 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!outputUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Scanned Document</span>
            </button>
          </div>

          {/* Preview */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Scanned Preview
            </h2>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center min-h-[420px]">
              {outputUrl ? (
                <img
                  src={outputUrl}
                  alt="Scanned document preview"
                  className="max-h-[480px] w-auto object-contain rounded shadow-sm"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <p className="text-xs text-slate-500">Processing scan filter...</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
