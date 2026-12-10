import jsQR from 'jsqr';
import { Camera, CameraOff, ExternalLink, QrCode, Upload } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CopyButton } from '../CopyButton';

function parseWifiPayload(raw: string): { ssid: string; security: string; password: string } | null {
  if (!raw.startsWith('WIFI:')) return null;
  const get = (key: string) => {
    const m = raw.match(new RegExp(`${key}:([^;]*)`));
    return m ? m[1] : '';
  };
  return {
    ssid: get('S'),
    security: get('T') || 'Open',
    password: get('P'),
  };
}

export function QrReaderTool() {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [decoded, setDecoded] = useState<string>('');
  const [statusError, setStatusError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [stopCamera, previewUrl]);

  const decodeImageFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setStatusError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    stopCamera();
    setStatusError('');
    setDecoded('');

    const url = URL.createObjectURL(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });

    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height);
      if (code?.data) {
        setDecoded(code.data);
      } else {
        setStatusError('No QR code detected in this image. Try a clearer or closer screenshot.');
      }
    };
    img.onerror = () => {
      setStatusError('Could not read the selected image.');
    };
    img.src = url;
  }, [stopCamera]);

  // Support Ctrl/Cmd+V image paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) =>
        i.type.startsWith('image/')
      );
      const file = item?.getAsFile();
      if (file) {
        decodeImageFile(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [decodeImageFile]);

  const startCamera = async () => {
    setStatusError('');
    setDecoded('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const scanFrame = () => {
          if (!streamRef.current || !videoRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQR(imgData.data, imgData.width, imgData.height);
            if (result?.data) {
              setDecoded(result.data);
              stopCamera();
              return;
            }
          }
          rafRef.current = window.requestAnimationFrame(scanFrame);
        };

        rafRef.current = window.requestAnimationFrame(scanFrame);
      });
    } catch {
      setStatusError('Camera access was denied or is unavailable on this device.');
      stopCamera();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) decodeImageFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) decodeImageFile(file);
  };

  const isWebUrl = useMemo(() => {
    try {
      const u = new URL(decoded);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }, [decoded]);

  const wifiInfo = useMemo(() => parseWifiPayload(decoded), [decoded]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Scanner / Image Dropzone */}
      <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Scan Source
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <CameraOff className="w-3.5 h-3.5" />
                <span>Stop Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Use Camera</span>
              </button>
            )}
          </div>
        </div>

        {cameraActive ? (
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors min-h-[260px] flex flex-col items-center justify-center ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-indigo-400'
            }`}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Uploaded QR code"
                className="max-h-56 w-auto object-contain rounded"
                referrerPolicy="no-referrer"
              />
            ) : (
              <>
                <QrCode className="w-9 h-9 text-slate-400 dark:text-slate-500" />
                <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                  Drop an image, click to upload, or paste (Ctrl/Cmd+V)
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Decodes directly in your browser without uploading files.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Decoded Output */}
      <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Decoded Result
          </h2>
          {decoded && <CopyButton text={decoded} label="Copy Text" variant="primary" />}
        </div>

        {statusError && (
          <div className="rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-300">
            {statusError}
          </div>
        )}

        {!decoded && !statusError ? (
          <div className="py-16 text-center border-t border-slate-100 dark:border-slate-800">
            <p className="text-sm text-slate-600 dark:text-slate-300">Waiting for a QR code</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Upload a screenshot or start the camera to read the encoded link or text.
            </p>
          </div>
        ) : decoded ? (
          <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 break-all">
              {decoded}
            </div>

            {isWebUrl && (
              <a
                href={decoded}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Link Safely</span>
              </a>
            )}

            {wifiInfo && (
              <dl className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Wi-Fi Network</dt>
                  <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {wifiInfo.ssid}
                  </dd>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Security</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100">{wifiInfo.security}</dd>
                </div>
                {wifiInfo.password && (
                  <div className="px-4 py-2.5 flex justify-between items-center">
                    <dt className="text-slate-500 dark:text-slate-400">Password</dt>
                    <dd className="font-mono text-slate-900 dark:text-slate-100">
                      {wifiInfo.password}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
