import { ArrowLeftRight, CheckCircle2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

const SAMPLE_JSON = `{
  "service": "DeskKit",
  "version": 2,
  "features": ["calculator", "qr-code", "online-notes", "coder"],
  "settings": {
    "darkMode": true,
    "autoSave": true
  }
}`;

function sortJsonKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortJsonKeys);
  if (val !== null && typeof val === 'object') {
    return Object.keys(val as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = sortJsonKeys((val as Record<string, unknown>)[key]);
        return acc;
      }, {});
  }
  return val;
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function JsonEncoderTool() {
  const [tab, setTab] = useState<'json' | 'encode'>('json');

  // JSON Formatter state
  const [jsonInput, setJsonInput] = useState(SAMPLE_JSON);
  const [indent, setIndent] = useState<2 | 4>(2);

  // Encoder state
  const [encodeMode, setEncodeMode] = useState<'base64' | 'url'>('base64');
  const [encodeInput, setEncodeInput] = useState('Hello, DeskKit!');
  const [encodeOutput, setEncodeOutput] = useState('SGVsbG8sIERlc2tLaXQh');
  const [encodeError, setEncodeError] = useState('');

  const jsonValidation = useMemo(() => {
    if (!jsonInput.trim()) return { valid: false, error: 'Enter JSON to validate.' };
    try {
      JSON.parse(jsonInput);
      return { valid: true, error: '' };
    } catch (err) {
      return {
        valid: false,
        error: err instanceof Error ? err.message : 'Invalid JSON',
      };
    }
  }, [jsonInput]);

  const formatJson = (spaces: number, sorted = false) => {
    try {
      const parsed = JSON.parse(jsonInput);
      const target = sorted ? sortJsonKeys(parsed) : parsed;
      setJsonInput(JSON.stringify(target, null, spaces));
    } catch {
      // Error already surfaced in validation indicator
    }
  };

  const runEncode = () => {
    setEncodeError('');
    try {
      const res =
        encodeMode === 'base64'
          ? encodeBase64Utf8(encodeInput)
          : encodeURIComponent(encodeInput);
      setEncodeOutput(res);
    } catch {
      setEncodeError('Could not encode input.');
    }
  };

  const runDecode = () => {
    setEncodeError('');
    try {
      const res =
        encodeMode === 'base64'
          ? decodeBase64Utf8(encodeInput)
          : decodeURIComponent(encodeInput);
      setEncodeOutput(res);
    } catch {
      setEncodeError(
        encodeMode === 'base64' ? 'Invalid Base64 string.' : 'Invalid URL-encoded string.'
      );
    }
  };

  const swapEncodeIO = () => {
    setEncodeError('');
    setEncodeInput(encodeOutput);
    setEncodeOutput(encodeInput);
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setTab('json')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'json'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          JSON Formatter
        </button>
        <button
          type="button"
          onClick={() => setTab('encode')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'encode'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Base64 & URL Encoder
        </button>
      </div>

      {tab === 'json' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => formatJson(indent)}
                disabled={!jsonValidation.valid}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
              >
                Prettify
              </button>
              <button
                type="button"
                onClick={() => formatJson(0)}
                disabled={!jsonValidation.valid}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                Minify
              </button>
              <button
                type="button"
                onClick={() => formatJson(indent, true)}
                disabled={!jsonValidation.valid}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                Sort Keys
              </button>
              <select
                aria-label="Indentation spaces"
                value={indent}
                onChange={(e) => setIndent(Number(e.target.value) as 2 | 4)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setJsonInput(SAMPLE_JSON)}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Sample
              </button>
              <CopyButton text={jsonInput} label="Copy JSON" variant="subtle" />
            </div>
          </div>

          <textarea
            rows={14}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste JSON here..."
            aria-label="JSON input"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex items-center gap-2 text-xs">
            {jsonValidation.valid ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Valid JSON</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{jsonValidation.error}</span>
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setEncodeMode('base64');
                  setEncodeError('');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  encodeMode === 'base64'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Base64
              </button>
              <button
                type="button"
                onClick={() => {
                  setEncodeMode('url');
                  setEncodeError('');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  encodeMode === 'url'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                URL Component
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={runEncode}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
              >
                Encode
              </button>
              <button
                type="button"
                onClick={runDecode}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Decode
              </button>
              <button
                type="button"
                onClick={swapEncodeIO}
                aria-label="Swap input and output"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {encodeError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{encodeError}</p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="enc-in" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Input
              </label>
              <textarea
                id="enc-in"
                rows={8}
                value={encodeInput}
                onChange={(e) => setEncodeInput(e.target.value)}
                spellCheck={false}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="enc-out" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Output
                </label>
                <CopyButton text={encodeOutput} label="Copy Output" variant="subtle" />
              </div>
              <textarea
                id="enc-out"
                rows={8}
                readOnly
                value={encodeOutput}
                spellCheck={false}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
