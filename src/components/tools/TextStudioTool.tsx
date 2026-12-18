import { RotateCcw, Trash2, Sparkles, Wand2, Loader2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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

const SAMPLE_TEXT = `DeskKit brings everyday utilities together in one focused workspace.
Clean typography, fast keyboard shortcuts, and instant formatting save minutes every day.`;

const TONE_OPTIONS = [
  { id: 'professional', label: 'Professional & Polished' },
  { id: 'friendly', label: 'Friendly & Casual' },
  { id: 'concise', label: 'Concise & Direct' },
  { id: 'bullets', label: 'Convert to Bullet Points' },
  { id: 'grammar', label: 'Fix Grammar & Flow' },
  { id: 'creative', label: 'Creative & Engaging' },
];

export function TextStudioTool() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [previousText, setPreviousText] = useState<string | null>(null);

  // AI Modal state
  const [showAiModal, setShowAiModal] = useState(false);
  const [selectedTone, setSelectedTone] = useState(TONE_OPTIONS[0].id);
  const [aiBusy, setAiBusy] = useState(false);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [model, setModel] = useState(() => localStorage.getItem(LS_OPENROUTER_MODEL) || DEFAULT_OPENROUTER_MODEL);

  const stats = useMemo(() => {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s/g, '').length;
    const lines = text ? text.split(/\r?\n/).length : 0;
    const sentences = trimmed ? trimmed.split(/[.!?]+(?:\s|$)/).filter(Boolean).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\r?\n\s*\r?\n/).filter(Boolean).length : 0;
    const readingSec = Math.ceil((words / 200) * 60);
    const readingLabel =
      words === 0 ? '0 sec' : readingSec < 60 ? `${readingSec} sec` : `${Math.ceil(readingSec / 60)} min`;

    return { words, chars, charsNoSpaces, lines, sentences, paragraphs, readingLabel };
  }, [text]);

  const applyTransform = (fn: (src: string) => string) => {
    setPreviousText(text);
    setText(fn(text));
  };

  const handleUndo = () => {
    if (previousText !== null) {
      setText(previousText);
      setPreviousText(null);
    }
  };

  const transforms: { label: string; fn: (s: string) => string }[] = [
    { label: 'UPPERCASE', fn: (s) => s.toUpperCase() },
    { label: 'lowercase', fn: (s) => s.toLowerCase() },
    {
      label: 'Title Case',
      fn: (s) =>
        s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()),
    },
    {
      label: 'Sentence case',
      fn: (s) =>
        s
          .toLowerCase()
          .replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase()),
    },
    {
      label: 'kebab-case',
      fn: (s) =>
        s
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .replace(/\s+/g, '-'),
    },
    {
      label: 'snake_case',
      fn: (s) =>
        s
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9\s_]/g, '')
          .replace(/\s+/g, '_'),
    },
    {
      label: 'Trim Extra Spaces',
      fn: (s) =>
        s
          .split(/\r?\n/)
          .map((line) => line.replace(/[ \t]+/g, ' ').trim())
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim(),
    },
    {
      label: 'Remove Duplicate Lines',
      fn: (s) => Array.from(new Set(s.split(/\r?\n/))).join('\n'),
    },
    {
      label: 'Sort Lines A–Z',
      fn: (s) => s.split(/\r?\n/).sort((a, b) => a.localeCompare(b)).join('\n'),
    },
  ];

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

  const handleAiRewrite = async () => {
    if (!text.trim()) return;
    setAiBusy(true);
    try {
      let full = '';
      const toneObj = TONE_OPTIONS.find((t) => t.id === selectedTone);
      const prompt = `Rewrite the following text with this tone/objective: "${toneObj?.label ?? selectedTone}". Return ONLY the rewritten text without conversational filler or markdown quotes unless requested.\n\nText:\n${text}`;

      await streamOpenRouterChat({
        apiKey,
        model,
        messages: [
          {
            role: 'system',
            content: 'You are an expert copyeditor and writing assistant. Return only the polished/rewritten text.',
          },
          { role: 'user', content: prompt },
        ],
        onToken: (chunk: string) => {
          full = chunk;
        },
      });

      if (full.trim()) {
        setPreviousText(text);
        setText(full.trim());
        setShowAiModal(false);
      }
    } catch (err) {
      console.error('AI rewrite failed:', err);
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
                  AI Tone Rewriter & Polisher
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
                  Select Tone / Style
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {TONE_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTone(t.id)}
                      className={`px-3 py-2 text-xs font-medium rounded-xl border text-left cursor-pointer transition-colors ${
                        selectedTone === t.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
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
                  onClick={() => void handleAiRewrite()}
                  disabled={aiBusy || !text.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  <span>{aiBusy ? 'Rewriting...' : 'Rewrite Text'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Live Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Words', value: stats.words },
          { label: 'Characters', value: stats.chars },
          { label: 'No Spaces', value: stats.charsNoSpaces },
          { label: 'Sentences', value: stats.sentences },
          { label: 'Paragraphs', value: stats.paragraphs },
          { label: 'Lines', value: stats.lines },
          { label: 'Read Time', value: stats.readingLabel },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{metric.label}</div>
            <div className="mt-1 text-lg font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* Editor + Transform Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="text-studio-input" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Text Input
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {previousText !== null && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPreviousText(text);
                setText('');
              }}
              disabled={!text}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-45 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              disabled={!text.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-45 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Polish & Rewrite</span>
            </button>
            <CopyButton text={text} label="Copy Text" variant="primary" />
          </div>
        </div>

        <textarea
          id="text-studio-input"
          rows={9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste or type text here to count words and transform formatting..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />

        <div className="space-y-2 pt-2">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Quick Transformations
          </div>
          <div className="flex flex-wrap gap-2">
            {transforms.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => applyTransform(t.fn)}
                disabled={!text}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-500/60 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
