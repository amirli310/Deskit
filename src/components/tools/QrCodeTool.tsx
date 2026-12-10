import { AlertTriangle, Check, Copy, Download, Eye, EyeOff } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

type QrPreset = 'text' | 'wifi' | 'email' | 'phone';
type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const sRGB = channel / 255;
    return sRGB <= 0.03928 ? sRGB / 12.92 : Math.pow((sRGB + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const brightest = Math.max(l1, l2);
  const darkest = Math.min(l1, l2);
  return (brightest + 0.05) / (darkest + 0.05);
}

export function QrCodeTool() {
  const [preset, setPreset] = useState<QrPreset>('text');

  // Text / URL state
  const [textValue, setTextValue] = useState('https://example.com');

  // Wi-Fi state
  const [wifiSsid, setWifiSsid] = useState('HomeNetwork');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);
  const [showWifiPass, setShowWifiPass] = useState(false);

  // Email state
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Phone / SMS state
  const [phoneType, setPhoneType] = useState<'tel' | 'sms'>('tel');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsBody, setSmsBody] = useState('');

  // Appearance & Export options
  const [ecLevel, setEcLevel] = useState<ErrorCorrectionLevel>('M');
  const [fgColor, setFgColor] = useState('#0F172A');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [margin, setMargin] = useState(2);
  const [exportSize, setExportSize] = useState<256 | 512 | 1024>(512);

  // Output state
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [genError, setGenError] = useState<string>('');
  const [copiedImage, setCopiedImage] = useState(false);

  const payload = useMemo(() => {
    switch (preset) {
      case 'text':
        return textValue.trim();
      case 'wifi': {
        if (!wifiSsid.trim()) return '';
        const esc = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
        const passPart = wifiEncryption === 'nopass' ? '' : `P:${esc(wifiPassword)};`;
        return `WIFI:T:${wifiEncryption};S:${esc(wifiSsid.trim())};${passPart}H:${wifiHidden};;`;
      }
      case 'email': {
        if (!emailTo.trim()) return '';
        const params = new URLSearchParams();
        if (emailSubject.trim()) params.set('subject', emailSubject.trim());
        if (emailBody.trim()) params.set('body', emailBody.trim());
        const qs = params.toString();
        return `mailto:${emailTo.trim()}${qs ? `?${qs}` : ''}`;
      }
      case 'phone': {
        if (!phoneNumber.trim()) return '';
        const cleaned = phoneNumber.trim();
        if (phoneType === 'tel') return `tel:${cleaned}`;
        return smsBody.trim() ? `smsto:${cleaned}:${smsBody.trim()}` : `smsto:${cleaned}`;
      }
    }
  }, [preset, textValue, wifiSsid, wifiPassword, wifiEncryption, wifiHidden, emailTo, emailSubject, emailBody, phoneType, phoneNumber, smsBody]);

  const scanContrast = useMemo(() => {
    try {
      return contrastRatio(fgColor, bgColor);
    } catch {
      return 21;
    }
  }, [fgColor, bgColor]);

  useEffect(() => {
    let active = true;
    if (!payload) {
      setPngDataUrl('');
      setSvgMarkup('');
      setGenError('');
      return;
    }

    const opts = {
      errorCorrectionLevel: ecLevel,
      margin,
      width: exportSize,
      color: {
        dark: fgColor,
        light: bgColor,
      },
    };

    Promise.all([
      QRCode.toDataURL(payload, opts),
      QRCode.toString(payload, { ...opts, type: 'svg' }),
    ])
      .then(([url, svg]) => {
        if (!active) return;
        setPngDataUrl(url);
        setSvgMarkup(svg);
        setGenError('');
      })
      .catch(() => {
        if (!active) return;
        setGenError('Content exceeds maximum QR code capacity for this error level.');
      });

    return () => {
      active = false;
    };
  }, [payload, ecLevel, margin, exportSize, fgColor, bgColor]);

  const downloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement('a');
    link.href = pngDataUrl;
    link.download = `qr-code-${preset}-${exportSize}px.png`;
    link.click();
  };

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qr-code-${preset}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyPngImage = async () => {
    if (!pngDataUrl || typeof ClipboardItem === 'undefined') return;
    try {
      const res = await fetch(pngDataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 1800);
    } catch {
      // Fallback ignored if browser denies image clipboard
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Content & Customization */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
        {/* Preset Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            QR Content Type
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'text', label: 'URL / Text' },
                { id: 'wifi', label: 'Wi-Fi' },
                { id: 'email', label: 'Email' },
                { id: 'phone', label: 'Phone / SMS' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreset(tab.id)}
                className={`px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  preset === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Form Fields */}
        {preset === 'text' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="qr-text" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Website URL or Plain Text
              </label>
              <button
                type="button"
                onClick={() => setTextValue('')}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <textarea
              id="qr-text"
              rows={4}
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              placeholder="https://example.com or any message..."
              className={inputClass}
            />
          </div>
        )}

        {preset === 'wifi' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="wifi-ssid" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Network Name (SSID)
                </label>
                <input
                  id="wifi-ssid"
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="My Wi-Fi"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="wifi-sec" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Security
                </label>
                <select
                  id="wifi-sec"
                  value={wifiEncryption}
                  onChange={(e) => setWifiEncryption(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className={inputClass}
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">None (Open)</option>
                </select>
              </div>
            </div>

            {wifiEncryption !== 'nopass' && (
              <div className="space-y-1.5">
                <label htmlFor="wifi-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="wifi-pass"
                    type={showWifiPass ? 'text' : 'password'}
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    placeholder="Network password"
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowWifiPass((v) => !v)}
                    aria-label={showWifiPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showWifiPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={wifiHidden}
                onChange={(e) => setWifiHidden(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Hidden SSID network</span>
            </label>
          </div>
        )}

        {preset === 'email' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="email-to" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Recipient Email
                </label>
                <input
                  id="email-to"
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="hello@example.com"
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="email-sub" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  id="email-sub"
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Quick question"
                  className={inputClass}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="email-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Message
              </label>
              <textarea
                id="email-body"
                rows={3}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Write a pre-filled email body..."
                className={inputClass}
              />
            </div>
          </div>
        )}

        {preset === 'phone' && (
          <div className="space-y-4">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setPhoneType('tel')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  phoneType === 'tel'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Phone Call
              </button>
              <button
                type="button"
                onClick={() => setPhoneType('sms')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  phoneType === 'sms'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Text Message (SMS)
              </button>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="phone-num" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Phone Number
              </label>
              <input
                id="phone-num"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+1 555 234 5678"
                className={inputClass}
              />
            </div>
            {phoneType === 'sms' && (
              <div className="space-y-1.5">
                <label htmlFor="sms-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pre-filled SMS Message (optional)
                </label>
                <textarea
                  id="sms-body"
                  rows={2}
                  value={smsBody}
                  onChange={(e) => setSmsBody(e.target.value)}
                  placeholder="Hi there!"
                  className={inputClass}
                />
              </div>
            )}
          </div>
        )}

        {/* Style & Technical Options */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Appearance & Export Settings
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                Foreground Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  aria-label="QR Foreground Color"
                  className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={fgColor.toUpperCase()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) setFgColor(val);
                  }}
                  className={`${inputClass} font-mono uppercase py-2`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                Background Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  aria-label="QR Background Color"
                  className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={bgColor.toUpperCase()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) setBgColor(val);
                  }}
                  className={`${inputClass} font-mono uppercase py-2`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="qr-ec" className="block text-xs text-slate-600 dark:text-slate-400">
                Error Correction
              </label>
              <select
                id="qr-ec"
                value={ecLevel}
                onChange={(e) => setEcLevel(e.target.value as ErrorCorrectionLevel)}
                className={`${inputClass} py-2`}
              >
                <option value="L">Low (7%)</option>
                <option value="M">Medium (15%)</option>
                <option value="Q">Quartile (25%)</option>
                <option value="H">High (30%)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="qr-size" className="block text-xs text-slate-600 dark:text-slate-400">
                PNG Resolution
              </label>
              <select
                id="qr-size"
                value={exportSize}
                onChange={(e) => setExportSize(Number(e.target.value) as 256 | 512 | 1024)}
                className={`${inputClass} py-2`}
              >
                <option value={256}>256 × 256 px</option>
                <option value={512}>512 × 512 px</option>
                <option value={1024}>1024 × 1024 px</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <label htmlFor="qr-margin">Quiet Margin</label>
                <span className="font-mono tabular-nums">{margin}</span>
              </div>
              <input
                id="qr-margin"
                type="range"
                min={0}
                max={6}
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer mt-2"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Live Preview & Downloads */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Live Preview
          </h2>
          {payload && (
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {payload.length} chars
            </span>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 flex items-center justify-center min-h-[280px]">
          {genError ? (
            <div className="text-center space-y-2 max-w-xs">
              <AlertTriangle className="w-6 h-6 mx-auto text-amber-600 dark:text-amber-400" />
              <p className="text-xs text-slate-600 dark:text-slate-300">{genError}</p>
            </div>
          ) : !payload ? (
            <div className="text-center space-y-1.5 max-w-xs">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Enter content to generate QR code
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your QR code updates instantly as you type.
              </p>
            </div>
          ) : (
            <img
              src={pngDataUrl}
              alt="Generated QR code"
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-lg shadow-xs object-contain"
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        {scanContrast < 3 && payload && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-300/70 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Low color contrast ({scanContrast.toFixed(1)}:1). Most cameras need strong contrast between foreground and background to scan reliably.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={downloadPng}
            disabled={!pngDataUrl || !!genError}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download PNG</span>
          </button>

          <button
            type="button"
            onClick={downloadSvg}
            disabled={!svgMarkup || !!genError}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download SVG</span>
          </button>

          <button
            type="button"
            onClick={copyPngImage}
            disabled={!pngDataUrl || !!genError}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            {copiedImage ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{copiedImage ? 'Image Copied' : 'Copy PNG'}</span>
          </button>

          <CopyButton
            text={svgMarkup}
            label="Copy SVG"
            copiedLabel="SVG Copied"
            variant="subtle"
            disabled={!svgMarkup || !!genError}
          />
        </div>
      </div>
    </div>
  );
}
