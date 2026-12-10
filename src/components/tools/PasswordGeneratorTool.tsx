import { Eye, EyeOff, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NUMBERS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
const AMBIGUOUS = new Set(['0', 'O', 'o', '1', 'l', 'I']);

const WORDS = [
  'amber', 'anchor', 'apple', 'apron', 'arch', 'arrow', 'aspen', 'atlas', 'autumn', 'badge',
  'baker', 'bamboo', 'beacon', 'berry', 'birch', 'bison', 'blade', 'blanket', 'bloom', 'boulder',
  'breeze', 'bridge', 'brook', 'bucket', 'cabin', 'cactus', 'camel', 'candle', 'canyon', 'canvas',
  'cedar', 'chalet', 'cherry', 'chime', 'cider', 'cipher', 'citron', 'clover', 'cobalt', 'compass',
  'copper', 'coral', 'cotton', 'creek', 'crest', 'cricket', 'crystal', 'cypress', 'daisy', 'dawn',
  'delta', 'desert', 'dolphin', 'drizzle', 'dune', 'eagle', 'echo', 'ember', 'emerald', 'falcon',
  'fern', 'fiddle', 'finch', 'flint', 'flora', 'forest', 'fossil', 'fountain', 'frost', 'garden',
  'garnet', 'geyser', 'glacier', 'glen', 'granite', 'gravel', 'harbor', 'harvest', 'hazel', 'heather',
  'heron', 'hickory', 'horizon', 'indigo', 'island', 'ivory', 'jasper', 'juniper', 'kayak', 'kettle',
  'kestrel', 'lagoon', 'lantern', 'larch', 'laurel', 'lemon', 'lichen', 'linden', 'lotus', 'lunar',
  'maple', 'marble', 'meadow', 'melon', 'mesa', 'mineral', 'mint', 'mirage', 'mist', 'monarch',
  'moss', 'nectar', 'needle', 'north', 'nutmeg', 'oak', 'oasis', 'ocean', 'olive', 'onyx',
  'opal', 'orchard', 'orchid', 'oriole', 'osprey', 'otter', 'paddock', 'pebble', 'pelican', 'pepper',
  'petal', 'pewter', 'pine', 'planet', 'plover', 'plum', 'pocket', 'poplar', 'prairie', 'prism',
  'quartz', 'quiver', 'radish', 'rain', 'raven', 'redwood', 'reef', 'ridge', 'ripple', 'river',
  'robin', 'rocket', 'rose', 'rowan', 'ruby', 'saffron', 'sage', 'salmon', 'sand', 'sapphire',
  'scarlet', 'sequoia', 'shadow', 'shell', 'sierra', 'silver', 'slate', 'snow', 'solar', 'sorrel',
  'sparrow', 'spruce', 'star', 'stone', 'stream', 'summit', 'sunlit', 'sycamore', 'tangerine', 'thistle',
  'thunder', 'timber', 'topaz', 'trail', 'tulip', 'tundra', 'turnip', 'umber', 'valley', 'velvet',
  'verbena', 'violet', 'walnut', 'wave', 'willow', 'wind', 'winter', 'wren', 'yarrow', 'zephyr',
];

function secureRandomInt(max: number): number {
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let rand = 0;
  do {
    crypto.getRandomValues(array);
    rand = array[0];
  } while (rand >= limit);
  return rand % max;
}

export function PasswordGeneratorTool() {
  const [mode, setMode] = useState<'password' | 'passphrase'>('password');

  // Password mode
  const [length, setLength] = useState(16);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useSymbols, setUseSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);

  // Passphrase mode
  const [wordCount, setWordCount] = useState(4);
  const [separator, setSeparator] = useState<'-' | '_' | '.' | ' '>('-');
  const [capitalizeWords, setCapitalizeWords] = useState(true);
  const [appendNumber, setAppendNumber] = useState(true);

  const [revealed, setRevealed] = useState(true);
  const [password, setPassword] = useState('');
  const [batch, setBatch] = useState<string[]>([]);

  const generateSingle = useCallback((): { value: string; entropy: number } => {
    if (mode === 'passphrase') {
      const chosen: string[] = [];
      for (let i = 0; i < wordCount; i++) {
        let word = WORDS[secureRandomInt(WORDS.length)];
        if (capitalizeWords) {
          word = word.charAt(0).toUpperCase() + word.slice(1);
        }
        chosen.push(word);
      }
      let result = chosen.join(separator);
      let entropy = wordCount * Math.log2(WORDS.length);
      if (appendNumber) {
        result += `${separator}${secureRandomInt(90) + 10}`;
        entropy += Math.log2(90);
      }
      return { value: result, entropy };
    }

    const filterAmbig = (chars: string) =>
      excludeAmbiguous ? [...chars].filter((c) => !AMBIGUOUS.has(c)).join('') : chars;

    const pools: string[] = [];
    if (useLower) pools.push(filterAmbig(LOWER));
    if (useUpper) pools.push(filterAmbig(UPPER));
    if (useNumbers) pools.push(filterAmbig(NUMBERS));
    if (useSymbols) pools.push(filterAmbig(SYMBOLS));

    if (pools.length === 0) {
      pools.push(filterAmbig(LOWER));
    }

    const fullPool = pools.join('');
    const chars: string[] = [];

    // Guarantee at least one char from each selected pool when length allows
    for (let i = 0; i < pools.length && i < length; i++) {
      const pool = pools[i];
      chars.push(pool[secureRandomInt(pool.length)]);
    }
    while (chars.length < length) {
      chars.push(fullPool[secureRandomInt(fullPool.length)]);
    }

    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    const entropy = length * Math.log2(fullPool.length);
    return { value: chars.join(''), entropy };
  }, [
    mode,
    length,
    useLower,
    useUpper,
    useNumbers,
    useSymbols,
    excludeAmbiguous,
    wordCount,
    separator,
    capitalizeWords,
    appendNumber,
  ]);

  const regenerateAll = useCallback(() => {
    setPassword(generateSingle().value);
    setBatch(Array.from({ length: 4 }, () => generateSingle().value));
  }, [generateSingle]);

  useEffect(() => {
    regenerateAll();
  }, [regenerateAll]);

  const entropyBits = useMemo(() => {
    return Math.round(generateSingle().entropy);
  }, [generateSingle]);

  const strength = useMemo(() => {
    if (entropyBits < 45) return { label: 'Weak', barClass: 'bg-rose-500 w-1/4', textClass: 'text-rose-600 dark:text-rose-400', strong: false };
    if (entropyBits < 65) return { label: 'Fair', barClass: 'bg-amber-500 w-2/4', textClass: 'text-amber-600 dark:text-amber-400', strong: false };
    if (entropyBits < 90) return { label: 'Strong', barClass: 'bg-emerald-500 w-3/4', textClass: 'text-emerald-600 dark:text-emerald-400', strong: true };
    return { label: 'Very Strong', barClass: 'bg-emerald-600 w-full', textClass: 'text-emerald-600 dark:text-emerald-400', strong: true };
  }, [entropyBits]);

  const atLeastOneCharset = useUpper || useLower || useNumbers || useSymbols;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Generator */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('password')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'password'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Random Password
            </button>
            <button
              type="button"
              onClick={() => setMode('passphrase')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === 'passphrase'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Passphrase
            </button>
          </div>

          <button
            type="button"
            onClick={regenerateAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Regenerate</span>
          </button>
        </div>

        {/* Output Field */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-lg sm:text-xl font-medium text-slate-900 dark:text-slate-50 break-all select-all">
              {revealed ? password : '•'.repeat(Math.min(password.length, 28))}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                aria-label={revealed ? 'Hide password' : 'Show password'}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <CopyButton text={password} label="Copy" variant="primary" />
            </div>
          </div>

          {/* Strength Bar */}
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${strength.barClass}`} />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={`inline-flex items-center gap-1.5 font-medium ${strength.textClass}`}>
                {strength.strong ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                <span>Strength: {strength.label}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {entropyBits} bits of entropy
              </span>
            </div>
          </div>
        </div>

        {/* Options */}
        {mode === 'password' ? (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pw-length" className="font-medium text-slate-700 dark:text-slate-300">
                  Length
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {length} characters
                </span>
              </div>
              <input
                id="pw-length"
                type="range"
                min={8}
                max={64}
                value={length}
                onChange={(e) => setLength(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Uppercase (A–Z)', checked: useUpper, set: setUseUpper },
                { label: 'Lowercase (a–z)', checked: useLower, set: setUseLower },
                { label: 'Numbers (0–9)', checked: useNumbers, set: setUseNumbers },
                { label: 'Symbols (!@#$%)', checked: useSymbols, set: setUseSymbols },
              ].map((opt) => (
                <label
                  key={opt.label}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    onChange={(e) => {
                      if (!e.target.checked && [useUpper, useLower, useNumbers, useSymbols].filter(Boolean).length <= 1) {
                        return;
                      }
                      opt.set(e.target.checked);
                    }}
                    className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={excludeAmbiguous}
                onChange={(e) => setExcludeAmbiguous(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Exclude similar-looking characters (0, O, 1, l, I)</span>
            </label>

            {!atLeastOneCharset && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                At least one character set must stay enabled.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pp-words" className="font-medium text-slate-700 dark:text-slate-300">
                  Word Count
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {wordCount} words
                </span>
              </div>
              <input
                id="pp-words"
                type="range"
                min={3}
                max={8}
                value={wordCount}
                onChange={(e) => setWordCount(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Word Separator
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { val: '-', label: 'Hyphen (-)' },
                    { val: '_', label: 'Underscore (_)' },
                    { val: '.', label: 'Period (.)' },
                    { val: ' ', label: 'Space' },
                  ] as const
                ).map((sep) => (
                  <button
                    key={sep.label}
                    type="button"
                    onClick={() => setSeparator(sep.val)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      separator === sep.val
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {sep.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={capitalizeWords}
                  onChange={(e) => setCapitalizeWords(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Capitalize words</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={appendNumber}
                  onChange={(e) => setAppendNumber(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Include a 2-digit number</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Alternative Candidates */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            More Options
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Generated locally via Web Crypto
          </span>
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
          {batch.map((candidate, idx) => (
            <li key={`${idx}-${candidate}`} className="py-3 flex items-center justify-between gap-3">
              <span className="font-mono text-xs sm:text-sm text-slate-800 dark:text-slate-200 break-all">
                {revealed ? candidate : '•'.repeat(Math.min(candidate.length, 22))}
              </span>
              <CopyButton text={candidate} label="Copy" variant="subtle" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
