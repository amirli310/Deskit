import {
  Check,
  Download,
  HardDrive,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { CopyButton } from '../CopyButton';

interface NoteItem {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = 'deskkit-local-notes';
const MAX_TITLE = 140;
const MAX_CONTENT = 50000;

function loadNotes(): NoteItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const now = Date.now();
      return [
        {
          id: 'note_welcome',
          title: 'Welcome to Local Notes',
          content:
            '# Local Notes\n\nEverything you write here is saved **locally in your browser**—no account or server required.\n\n- Switch between **Edit**, **Split**, and **Preview** modes above.\n- Pin important notes to keep them at the top.\n- Export individual notes as `.md` or back up all notes as JSON.',
          pinned: true,
          createdAt: now,
          updatedAt: now,
        },
      ];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (n): n is NoteItem =>
          Boolean(n && typeof n.id === 'string' && typeof n.title === 'string' && typeof n.content === 'string')
      );
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveNotesToStorage(notes: NoteItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // ignore quota errors
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs text-indigo-700 dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function SafeMarkdownPreview({ markdown }: { markdown: string }) {
  if (!markdown.trim()) {
    return (
      <p className="text-sm text-slate-400 dark:text-slate-500 italic">
        Nothing to preview yet. Switch to Edit or Split mode to start writing.
      </p>
    );
  }

  const lines = markdown.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  lines.forEach((line, index) => {
    if (line.trim().startsWith('```')) {
      if (inCode) {
        blocks.push(
          <pre
            key={`code-${index}`}
            className="rounded-lg bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto my-2"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }

    if (inCode) {
      codeLines.push(line);
      return;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h3 key={index} className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-4 mb-1">
          {renderInlineMarkdown(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h2 key={index} className="text-lg font-bold text-slate-900 dark:text-slate-50 mt-4 mb-1.5">
          {renderInlineMarkdown(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      blocks.push(
        <h1 key={index} className="text-xl font-bold text-slate-900 dark:text-slate-50 mt-3 mb-2">
          {renderInlineMarkdown(line.slice(2))}
        </h1>
      );
    } else if (/^\s*[-*]\s+/.test(line)) {
      const cleaned = line.replace(/^\s*[-*]\s+/, '');
      blocks.push(
        <div key={index} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300 pl-2">
          <span className="text-slate-400 select-none">•</span>
          <span>{renderInlineMarkdown(cleaned)}</span>
        </div>
      );
    } else if (line.trim() === '') {
      blocks.push(<div key={index} className="h-2.5" />);
    } else {
      blocks.push(
        <p key={index} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
  });

  if (inCode && codeLines.length > 0) {
    blocks.push(
      <pre
        key="code-tail"
        className="rounded-lg bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto my-2"
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
  }

  return <div className="space-y-1">{blocks}</div>;
}

function sortNotes(list: NoteItem[]): NoteItem[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function CloudNotesTool() {
  const [notes, setNotes] = useState<NoteItem[]>(() => sortNotes(loadNotes()));
  const [selectedId, setSelectedId] = useState<string | null>(() => loadNotes()[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('edit');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'dirty'>('idle');
  const [statusMessage, setStatusMessage] = useState('');

  const lastLoadedIdRef = useRef<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveNotesToStorage(notes);
  }, [notes]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (!activeNote) {
      setDraftTitle('');
      setDraftContent('');
      lastLoadedIdRef.current = null;
      setSaveState('idle');
      return;
    }

    if (lastLoadedIdRef.current !== activeNote.id) {
      setDraftTitle(activeNote.title);
      setDraftContent(activeNote.content);
      lastLoadedIdRef.current = activeNote.id;
      setSaveState('saved');
    }
  }, [activeNote]);

  const commitActiveNote = useCallback((noteId: string, rawTitle: string, rawContent: string) => {
    const safeTitle = (rawTitle.trim() || 'Untitled Note').slice(0, MAX_TITLE);
    const safeContent = rawContent.slice(0, MAX_CONTENT);
    setNotes((prev) =>
      sortNotes(
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                title: safeTitle,
                content: safeContent,
                updatedAt: Date.now(),
              }
            : n
        )
      )
    );
    setSaveState('saved');
  }, []);

  useEffect(() => {
    if (!activeNote) return;
    const safeTitle = (draftTitle.trim() || 'Untitled Note').slice(0, MAX_TITLE);
    const safeContent = draftContent.slice(0, MAX_CONTENT);

    if (activeNote.title === safeTitle && activeNote.content === safeContent) {
      return;
    }

    setSaveState('dirty');
    const timer = window.setTimeout(() => {
      commitActiveNote(activeNote.id, draftTitle, draftContent);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [activeNote, draftTitle, draftContent, commitActiveNote]);

  const handleCreateNote = () => {
    const now = Date.now();
    const newId = `note_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const newNote: NoteItem = {
      id: newId,
      title: 'Untitled Note',
      content: '',
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => sortNotes([newNote, ...prev]));
    setSelectedId(newId);
    setDraftTitle('Untitled Note');
    setDraftContent('');
    lastLoadedIdRef.current = newId;
    setSaveState('saved');
  };

  const handleTogglePin = (note: NoteItem) => {
    setNotes((prev) =>
      sortNotes(
        prev.map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned, updatedAt: Date.now() } : n))
      )
    );
  };

  const handleDeleteNote = (note: NoteItem) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== note.id);
      if (selectedId === note.id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleDownloadMarkdown = () => {
    if (!activeNote) return;
    const blob = new Blob([`# ${draftTitle}\n\n${draftContent}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = (draftTitle || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeName}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `deskkit-notes-backup.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) throw new Error('Invalid format');
        const valid = parsed.filter(
          (n): n is NoteItem =>
            Boolean(n && typeof n.id === 'string' && typeof n.title === 'string' && typeof n.content === 'string')
        );
        setNotes((prev) => {
          const byId = new Map(prev.map((n) => [n.id, n]));
          for (const item of valid) {
            byId.set(item.id, {
              id: item.id,
              title: item.title.slice(0, MAX_TITLE),
              content: item.content.slice(0, MAX_CONTENT),
              pinned: Boolean(item.pinned),
              createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
              updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
            });
          }
          return sortNotes(Array.from(byId.values()));
        });
        setStatusMessage(`Imported ${valid.length} notes`);
        window.setTimeout(() => setStatusMessage(''), 2500);
      } catch {
        setStatusMessage('Invalid notes backup file.');
        window.setTimeout(() => setStatusMessage(''), 2500);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, search]);

  return (
    <div className="space-y-4">
      {/* Local Storage Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
          <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>
            Saved locally in your browser &middot; <strong className="font-mono tabular-nums">{notes.length}</strong> notes
          </span>
          {statusMessage && (
            <span className="text-indigo-600 dark:text-indigo-400 font-medium">&middot; {statusMessage}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Notes Sidebar */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                aria-label="Search local notes"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleCreateNote}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="py-10 text-center space-y-2.5 border-t border-slate-100 dark:border-slate-800">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {notes.length === 0 ? 'No notes saved yet' : 'No matching notes'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {notes.length === 0
                  ? 'Create a note to store text or Markdown locally.'
                  : 'Try a different search query.'}
              </p>
              {notes.length === 0 && (
                <button
                  type="button"
                  onClick={handleCreateNote}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create First Note</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 max-h-[520px] overflow-y-auto">
              {filteredNotes.map((note) => {
                const isSelected = note.id === selectedId;
                return (
                  <li key={note.id} className="py-1.5">
                    <div
                      className={`rounded-lg p-3 flex items-start justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(note.id)}
                        className="text-left min-w-0 flex-1 space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          {note.pinned && (
                            <Pin className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {note.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {note.content.trim() || 'Empty note'}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(note)}
                          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                          className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                        >
                          {note.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note)}
                          aria-label="Delete note"
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Note Editor */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 min-h-[540px] flex flex-col">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-16">
              <StickyNote className="w-8 h-8 text-slate-300 dark:text-slate-600" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Select a note or create a new one
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Changes are saved automatically to your local browser storage.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateNote}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Note</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['edit', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setViewMode(m)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        viewMode === m
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mr-1">
                    {saveState === 'saved' && (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Saved locally</span>
                      </>
                    )}
                    {saveState === 'dirty' && <span>Saving...</span>}
                  </span>

                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.md</span>
                  </button>
                  <CopyButton text={draftContent} label="Copy" variant="subtle" />
                </div>
              </div>

              <input
                type="text"
                maxLength={MAX_TITLE}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Note title..."
                aria-label="Note title"
                className="w-full text-lg sm:text-xl font-bold bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 text-slate-900 dark:text-slate-50 focus:border-indigo-500 focus:outline-none"
              />

              <div
                className={`flex-1 grid gap-4 ${
                  viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {viewMode !== 'preview' && (
                  <textarea
                    value={draftContent}
                    maxLength={MAX_CONTENT}
                    onChange={(e) => setDraftContent(e.target.value)}
                    placeholder="Write your note in plain text or Markdown (# Headings, **bold**, *italic*, `code`, - bullets)..."
                    aria-label="Note content"
                    className="w-full min-h-[360px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none resize-y"
                  />
                )}

                {viewMode !== 'edit' && (
                  <div className="min-h-[360px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 p-4 overflow-y-auto">
                    <SafeMarkdownPreview markdown={draftContent} />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 pt-1">
                <span>{draftContent.length.toLocaleString()} / {MAX_CONTENT.toLocaleString()} chars</span>
                <span>Local storage</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
