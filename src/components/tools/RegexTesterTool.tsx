import { AlertCircle, Sparkles, Wand2, Loader2, X } from 'lucide-react';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { CopyButton } from '../CopyButton';
import { OpenRouterModelPicker } from '../OpenRouterModelPicker';
import {
  DEFAULT_OPENROUTER_MODEL,
  LS_OPENROUTER_KEY,
  LS_OPENROUTER_MODEL,
  fetchAllOpenRouterModels,
  readCachedModels,
  streamOpenRouterChat,
  type OpenRouterModel,
} from '../../lib/openrouter';

interface MatchItem {
  index: number;
  end: number;
  text: string;
  groups: string[];
}

const PRESETS = [
  { label: 'Email', pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}', flags: 'g' },
  { label: 'URL', pattern: 'https?:\\/\\/[\\w.-]+(?:\\.[\\w.-]+)+(?:[\\w\\-._~:/?#[\\]@!$&\'()*+,;=]*)', flags: 'g' },
  { label: 'Hex Color', pattern: '#(?:[0-9a-fA-F]{3}){1,2}\\b', flags: 'g' },
  { label: 'ISO Date', pattern: '\\b(\\d{4})-(\\d{2})-(\\d{2})\\b', flags: 'g' },
  { label: 'IPv4', pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', flags: 'g' },
];

const SAMPLE_TEXT = `Contact support@deskkit.app or sales@example.org before 2026-12-31.
Primary palette: #4F46E5 and #0F172A. Visit https://deskkit.app/docs for guides.`;

export function RegexTesterTool() {
  const [pattern, setPattern] = useState(PRESETS[0].pattern);
  const [flags, setFlags] = useState('g');
  const [testText, setTestText] = useState(SAMPLE_TEXT);
  const [replacePattern, setReplacePattern] = useState('');
  const [showReplace, setShowReplace] = useState(false);

  // AI Modal state
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [model, setModel] = useState(() => localStorage.getItem(LS_OPENROUTER_MODEL) || DEFAULT_OPENROUTER_MODEL);

  const toggleFlag = (flag: string) => {
    setFlags((prev) =>
      prev.includes(flag) ? prev.replace(flag, '') : prev + flag
    );
  };

  const { regex, error, matches, highlighted, replacedText } = useMemo(() => {
    if (!pattern) {
      return {
        regex: null,
        error: '',
        matches: [] as MatchItem[],
        highlighted: testText as ReactNode,
        replacedText: testText,
      };
    }

    try {
      const compiled = new RegExp(pattern, flags);
      const found: MatchItem[] = [];

      if (compiled.global) {
        let m: RegExpExecArray | null;
        while ((m = compiled.exec(testText)) !== null && found.length < 500) {
          found.push({
            index: m.index,
            end: m.index + m[0].length,
            text: m[0],
            groups: m.slice(1).map((g) => g ?? ''),
          });
          if (m[0].length === 0) {
            compiled.lastIndex++;
          }
        }
      } else {
        const m = compiled.exec(testText);
        if (m) {
          found.push({
            index: m.index,
            end: m.index + m[0].length,
            text: m[0],
            groups: m.slice(1).map((g) => g ?? ''),
          });
        }
      }

      // Build safe highlighted React fragments
      const nodes: ReactNode[] = [];
      let cursor = 0;
      found.forEach((item, idx) => {
        if (item.index > cursor) {
          nodes.push(<Fragment key={`t-${idx}`}>{testText.slice(cursor, item.index)}</Fragment>);
        }
        nodes.push(
          <mark
            key={`m-${idx}`}
            className="rounded px-0.5 bg-indigo-500/20 dark:bg-indigo-400/30 text-indigo-900 dark:text-indigo-100 ring-1 ring-indigo-500/40"
          >
            {item.text || '∅'}
          </mark>
        );
        cursor = item.end;
      });
      if (cursor < testText.length) {
        nodes.push(<Fragment key="tail">{testText.slice(cursor)}</Fragment>);
      }

      const rep = showReplace ? testText.replace(compiled, replacePattern) : '';

      return {
        regex: compiled,
        error: '',
        matches: found,
        highlighted: nodes.length > 0 ? nodes : testText,
        replacedText: rep,
      };
    } catch (err) {
      return {
        regex: null,
        error: err instanceof Error ? err.message : 'Invalid regular expression',
        matches: [] as MatchItem[],
        highlighted: testText as ReactNode,
        replacedText: '',
      };
    }
  }, [pattern, flags, testText, showReplace, replacePattern]);

  const [models, setModels] = useState<OpenRouterModel[]>(() => readCachedModels());
  const [refreshingModels, setRefreshingModels] = useState(false);

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      setModels(await fetchAllOpenRouterModels(true));
    } catch {
      // keep cache
    } finally {
      setRefreshingModels(false);
    }
  };

  const handleGenerateAiRegex = async () => {
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setAiResult('');
    try {
      let full = '';
      await streamOpenRouterChat({
        apiKey,
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are an expert regex engineer. Return the regex pattern and explanation. Put the regular expression pattern alone inside a code block like ```regex\nPATTERN\n``` or ```\nPATTERN\n```.',
          },
          { role: 'user', content: aiPrompt },
        ],
        onToken: (chunk: string) => {
          full = chunk;
          setAiResult(full);
        },
      });

      const matchRegex = full.match(/```(?:regex)?\s*\n([\s\S]*?)\n\s*```/i);
      if (matchRegex && matchRegex[1]) {
        const extracted = matchRegex[1].trim();
        if (extracted) {
          setPattern(extracted);
        }
      }
    } catch (err) {
      setAiResult(`Error: ${err instanceof Error ? err.message : 'Failed to generate regex'}`);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  AI Regex Generator
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  OpenRouter API Key
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    localStorage.setItem(LS_OPENROUTER_KEY, e.target.value);
                  }}
                  placeholder="sk-or-v1-..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select OpenRouter Model
                </label>
                <OpenRouterModelPicker
                  models={models}
                  selectedModelId={model}
                  onSelectModel={(m) => {
                    setModel(m);
                    localStorage.setItem(LS_OPENROUTER_MODEL, m);
                  }}
                  onRefreshCatalog={() => void handleRefreshModels()}
                  refreshing={refreshingModels}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Describe what you want to match
                </label>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Match a valid US phone number with optional country code (+1)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAiModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateAiRegex()}
                  disabled={aiBusy || !aiPrompt.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  <span>{aiBusy ? 'Generating...' : 'Generate & Apply'}</span>
                </button>
              </div>

              {aiResult && (
                <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 max-h-48 overflow-y-auto whitespace-pre-wrap">
                  {aiResult}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Pattern & Presets */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Common Patterns
            </span>
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Regex Generator</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPattern(p.pattern);
                  setFlags(p.flags);
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-500/60 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="flex-1 flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus-within:border-indigo-500">
            <span className="font-mono text-sm text-slate-400 select-none">/</span>
            <input
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Enter regex pattern..."
              aria-label="Regular expression pattern"
              className="flex-1 bg-transparent px-1.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <span className="font-mono text-sm text-slate-400 select-none">/{flags}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {(['g', 'i', 'm', 's'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => toggleFlag(f)}
                title={
                  f === 'g'
                    ? 'Global'
                    : f === 'i'
                      ? 'Case-insensitive'
                      : f === 'm'
                        ? 'Multiline'
                        : 'Dot matches newline'
                }
                className={`w-9 h-9 rounded-lg font-mono text-xs font-semibold border cursor-pointer ${
                  flags.includes(f)
                    ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f}
              </button>
            ))}
            <CopyButton text={regex ? `/${pattern}/${flags}` : pattern} label="Copy" variant="subtle" />
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Test String + Highlighted Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="regex-test" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Test String
              </label>
              <button
                type="button"
                onClick={() => setShowReplace((v) => !v)}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showReplace ? 'Hide Replace' : 'Test Replace'}
              </button>
            </div>
            <textarea
              id="regex-test"
              rows={6}
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Highlighted Matches
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {matches.length} {matches.length === 1 ? 'match' : 'matches'}
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 min-h-[110px]">
              {highlighted}
            </div>
          </div>

          {showReplace && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="regex-rep" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Replace Preview
                </label>
                <CopyButton text={replacedText} label="Copy Output" variant="subtle" />
              </div>
              <input
                id="regex-rep"
                type="text"
                value={replacePattern}
                onChange={(e) => setReplacePattern(e.target.value)}
                placeholder="Replacement text (supports $1, $2...)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                {replacedText}
              </pre>
            </div>
          )}
        </div>

        {/* Match List & Groups */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Match Details
          </h2>

          {matches.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              No matches found for the current pattern.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 max-h-[460px] overflow-y-auto">
              {matches.map((m, idx) => (
                <li key={`${idx}-${m.index}`} className="py-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                    <span>Match #{idx + 1}</span>
                    <span>
                      chars {m.index}–{m.end}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100 break-all">
                    {m.text || '(empty match)'}
                  </div>
                  {m.groups.length > 0 && (
                    <div className="pt-1 space-y-1">
                      {m.groups.map((grp, gIdx) => (
                        <div
                          key={gIdx}
                          className="font-mono text-[11px] text-slate-600 dark:text-slate-400"
                        >
                          <span className="text-indigo-600 dark:text-indigo-400">${gIdx + 1}:</span>{' '}
                          {grp || '(empty)'}
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
