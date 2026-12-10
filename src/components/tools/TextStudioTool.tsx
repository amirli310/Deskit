import { RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

const SAMPLE_TEXT = `DeskKit brings everyday utilities together in one focused workspace.
Clean typography, fast keyboard shortcuts, and instant formatting save minutes every day.`;

export function TextStudioTool() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [previousText, setPreviousText] = useState<string | null>(null);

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

  return (
    <div className="space-y-6">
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
