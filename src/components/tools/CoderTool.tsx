import {
  Download,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Replace,
  Save,
  Search,
  WrapText,
  X,
} from 'lucide-react';
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { CopyButton } from '../CopyButton';

type Language =
  | 'plaintext'
  | 'javascript'
  | 'typescript'
  | 'json'
  | 'html'
  | 'css'
  | 'python'
  | 'markdown';

interface EditorTab {
  id: string;
  name: string;
  language: Language;
  content: string;
  savedId?: string;
  dirty?: boolean;
}

interface LocalCodeFile {
  id: string;
  name: string;
  language: Language;
  content: string;
  updatedAt: number;
}

const TABS_STORAGE_KEY = 'deskkit-coder-tabs';
const ACTIVE_TAB_KEY = 'deskkit-coder-active-tab';
const SAVED_FILES_KEY = 'deskkit-local-code-files';

const LANGUAGES: { id: Language; label: string; ext: string }[] = [
  { id: 'plaintext', label: 'Plain Text', ext: 'txt' },
  { id: 'javascript', label: 'JavaScript', ext: 'js' },
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
  { id: 'json', label: 'JSON', ext: 'json' },
  { id: 'html', label: 'HTML', ext: 'html' },
  { id: 'css', label: 'CSS', ext: 'css' },
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'markdown', label: 'Markdown', ext: 'md' },
];

const MAX_CODE_CONTENT = 100000;

function detectLanguageFromFilename(name: string): Language {
  const lower = name.toLowerCase();
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

const KEYWORDS_BY_LANG: Record<Language, Set<string>> = {
  plaintext: new Set(),
  markdown: new Set(),
  json: new Set(['true', 'false', 'null']),
  html: new Set(),
  css: new Set(['important', 'from', 'to', 'px', 'rem', 'em', 'vh', 'vw']),
  javascript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
    'switch', 'case', 'break', 'import', 'export', 'from', 'default', 'async',
    'await', 'try', 'catch', 'throw', 'new', 'class', 'extends', 'true', 'false', 'null', 'undefined',
  ]),
  typescript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
    'switch', 'case', 'break', 'import', 'export', 'from', 'default', 'async',
    'await', 'try', 'catch', 'throw', 'new', 'class', 'extends', 'interface',
    'type', 'enum', 'implements', 'readonly', 'true', 'false', 'null', 'undefined',
  ]),
  python: new Set([
    'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'import',
    'from', 'as', 'class', 'try', 'except', 'finally', 'raise', 'with',
    'lambda', 'pass', 'break', 'continue', 'True', 'False', 'None', 'and', 'or', 'not',
  ]),
};

function highlightLine(line: string, lang: Language): ReactNode {
  if (lang === 'plaintext') return line || ' ';

  if (lang === 'markdown') {
    if (/^#{1,6}\s/.test(line)) {
      return <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{line}</span>;
    }
    if (/^\s*[-*]\s/.test(line)) {
      return <span className="text-emerald-700 dark:text-emerald-400">{line}</span>;
    }
    return line || ' ';
  }

  const trimmed = line.trimStart();
  if (
    (lang === 'javascript' || lang === 'typescript' || lang === 'css') &&
    (trimmed.startsWith('//') || trimmed.startsWith('/*'))
  ) {
    return <span className="text-slate-400 dark:text-slate-500 italic">{line}</span>;
  }
  if (lang === 'python' && trimmed.startsWith('#')) {
    return <span className="text-slate-400 dark:text-slate-500 italic">{line}</span>;
  }

  const kwSet = KEYWORDS_BY_LANG[lang];
  const tokenRegex =
    lang === 'html'
      ? /(<\/?[a-zA-Z0-9-]+|\/?>|"[^"]*"|'[^']*'|<!--[\s\S]*?-->)/g
      : /("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|`[^`\\]*(?:\\.[^`\\]*)*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  const parts = line.split(tokenRegex);
  return parts.map((part, i) => {
    if (!part) return null;
    if (
      (part.startsWith('"') && part.endsWith('"')) ||
      (part.startsWith("'") && part.endsWith("'")) ||
      (part.startsWith('`') && part.endsWith('`'))
    ) {
      return (
        <span key={i} className="text-emerald-600 dark:text-emerald-400">
          {part}
        </span>
      );
    }
    if (lang === 'html' && (part.startsWith('<') || part === '>' || part === '/>')) {
      return (
        <span key={i} className="text-indigo-600 dark:text-indigo-400">
          {part}
        </span>
      );
    }
    if (/^\d+(?:\.\d+)?$/.test(part)) {
      return (
        <span key={i} className="text-amber-600 dark:text-amber-400">
          {part}
        </span>
      );
    }
    if (kwSet.has(part)) {
      return (
        <span key={i} className="text-indigo-600 dark:text-indigo-400 font-medium">
          {part}
        </span>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const INITIAL_TABS: EditorTab[] = [
  {
    id: 'tab-1',
    name: 'example.js',
    language: 'javascript',
    content: `// Welcome to Coder — multi-tab text & code editor\nfunction greet(name) {\n  const message = "Hello, " + name;\n  return message;\n}\n\nconsole.log(greet("World"));\n`,
  },
  {
    id: 'tab-2',
    name: 'notes.txt',
    language: 'plaintext',
    content: 'Use Tab to indent, Ctrl/Cmd+F to find and replace, or open local files.\n',
  },
];

function loadStoredTabs(): EditorTab[] {
  try {
    const raw = localStorage.getItem(TABS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(
          (t): t is EditorTab =>
            Boolean(t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.content === 'string')
        );
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_TABS;
}

function loadSavedFiles(): LocalCodeFile[] {
  try {
    const raw = localStorage.getItem(SAVED_FILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (f): f is LocalCodeFile =>
            Boolean(f && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.content === 'string')
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function CoderTool() {
  const [tabs, setTabs] = useState<EditorTab[]>(loadStoredTabs);
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    try {
      const stored = localStorage.getItem(ACTIVE_TAB_KEY);
      if (stored) return stored;
    } catch {
      // ignore
    }
    return 'tab-1';
  });
  const [wordWrap, setWordWrap] = useState<boolean>(false);
  const [tabSize, setTabSize] = useState<2 | 4>(2);
  const [fontSize, setFontSize] = useState<12 | 13 | 14 | 16>(13);

  // Find & Replace bar
  const [showFind, setShowFind] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  // Cursor position
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Local Saved Files panel
  const [savedFiles, setSavedFiles] = useState<LocalCodeFile[]>(loadSavedFiles);
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  // Persist open tabs & saved files locally
  useEffect(() => {
    try {
      localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(tabs));
    } catch {
      // ignore quota errors
    }
  }, [tabs]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, activeTabId);
    } catch {
      // ignore
    }
  }, [activeTabId]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_FILES_KEY, JSON.stringify(savedFiles));
    } catch {
      // ignore quota errors
    }
  }, [savedFiles]);

  // Global Ctrl/Cmd+F handler while Coder is mounted
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowFind(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateActiveTab = (patch: Partial<EditorTab>) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, ...patch } : t))
    );
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  const updateCursor = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const lines = before.split('\n');
    setCursorInfo({
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    });
  };

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const indent = ' '.repeat(tabSize);
      const next = ta.value.slice(0, start) + indent + ta.value.slice(end);
      updateActiveTab({ content: next, dirty: true });
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + indent.length;
        updateCursor();
      });
    } else if (e.key === 'Enter') {
      const start = ta.selectionStart;
      const lineStart = ta.value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = ta.value.slice(lineStart, start);
      const indentMatch = currentLine.match(/^\s+/);
      if (indentMatch) {
        e.preventDefault();
        const indent = indentMatch[0];
        const end = ta.selectionEnd;
        const next = ta.value.slice(0, start) + '\n' + indent + ta.value.slice(end);
        updateActiveTab({ content: next, dirty: true });
        requestAnimationFrame(() => {
          ta.selectionStart = ta.selectionEnd = start + 1 + indent.length;
          updateCursor();
        });
      }
    }
  };

  const handleNewTab = () => {
    const idx = tabs.length + 1;
    const id = `tab-${Date.now()}`;
    const newTab: EditorTab = {
      id,
      name: `untitled-${idx}.txt`,
      language: 'plaintext',
      content: '',
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(id);
  };

  const handleCloseTab = (id: string) => {
    if (tabs.length === 1) {
      setTabs([{ id: `tab-${Date.now()}`, name: 'untitled-1.txt', language: 'plaintext', content: '' }]);
      return;
    }
    const idx = tabs.findIndex((t) => t.id === id);
    const nextTabs = tabs.filter((t) => t.id !== id);
    setTabs(nextTabs);
    if (activeTabId === id) {
      setActiveTabId(nextTabs[Math.max(0, idx - 1)].id);
    }
  };

  const handleOpenLocalFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result.slice(0, MAX_CODE_CONTENT) : '';
      const id = `tab-${Date.now()}`;
      setTabs((prev) => [
        ...prev,
        {
          id,
          name: file.name.slice(0, 120),
          language: detectLanguageFromFilename(file.name),
          content: text,
        },
      ]);
      setActiveTabId(id);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeTab.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeTab.name || 'document.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(activeTab.content);
      updateActiveTab({
        content: JSON.stringify(parsed, null, tabSize),
        language: 'json',
        dirty: true,
      });
    } catch {
      setSaveFeedback('Current tab is not valid JSON.');
      window.setTimeout(() => setSaveFeedback(''), 2500);
    }
  };

  const findMatchCount = useMemo(() => {
    if (!findText) return 0;
    const haystack = matchCase ? activeTab.content : activeTab.content.toLowerCase();
    const needle = matchCase ? findText : findText.toLowerCase();
    let count = 0;
    let pos = 0;
    while ((pos = haystack.indexOf(needle, pos)) !== -1) {
      count++;
      pos += needle.length;
    }
    return count;
  }, [activeTab.content, findText, matchCase]);

  const handleFindNext = () => {
    const ta = textareaRef.current;
    if (!ta || !findText) return;
    const haystack = matchCase ? ta.value : ta.value.toLowerCase();
    const needle = matchCase ? findText : findText.toLowerCase();
    let idx = haystack.indexOf(needle, ta.selectionEnd);
    if (idx === -1) idx = haystack.indexOf(needle, 0);
    if (idx !== -1) {
      ta.focus();
      ta.setSelectionRange(idx, idx + findText.length);
      updateCursor();
    }
  };

  const handleReplaceCurrent = () => {
    const ta = textareaRef.current;
    if (!ta || !findText) return;
    const selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    const matches = matchCase ? selected === findText : selected.toLowerCase() === findText.toLowerCase();
    if (matches) {
      const start = ta.selectionStart;
      const next = ta.value.slice(0, start) + replaceText + ta.value.slice(ta.selectionEnd);
      updateActiveTab({ content: next, dirty: true });
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start, start + replaceText.length);
      });
    } else {
      handleFindNext();
    }
  };

  const handleReplaceAll = () => {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');
    updateActiveTab({
      content: activeTab.content.replace(regex, replaceText),
      dirty: true,
    });
  };

  const handleSaveLocally = () => {
    const fileId = activeTab.savedId || `code_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const safeName = (activeTab.name.trim() || 'untitled.txt').slice(0, 120);
    const safeContent = activeTab.content.slice(0, MAX_CODE_CONTENT);
    const entry: LocalCodeFile = {
      id: fileId,
      name: safeName,
      language: activeTab.language,
      content: safeContent,
      updatedAt: Date.now(),
    };

    setSavedFiles((prev) => {
      const idx = prev.findIndex((f) => f.id === fileId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [entry, ...prev];
    });
    updateActiveTab({ savedId: fileId, dirty: false });
    setSaveFeedback('Saved locally');
    window.setTimeout(() => setSaveFeedback(''), 2200);
  };

  const openSavedFileInTab = (sf: LocalCodeFile) => {
    const existing = tabs.find((t) => t.savedId === sf.id);
    if (existing) {
      setActiveTabId(existing.id);
      setShowSavedPanel(false);
      return;
    }
    const id = `tab-${Date.now()}`;
    setTabs((prev) => [
      ...prev,
      {
        id,
        name: sf.name,
        language: sf.language,
        content: sf.content,
        savedId: sf.id,
        dirty: false,
      },
    ]);
    setActiveTabId(id);
    setShowSavedPanel(false);
  };

  const deleteSavedFile = (sf: LocalCodeFile) => {
    setSavedFiles((prev) => prev.filter((f) => f.id !== sf.id));
  };

  const lines = useMemo(() => activeTab.content.split('\n'), [activeTab.content]);

  const editorFontStyle = {
    fontSize: `${fontSize}px`,
    lineHeight: '22px',
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
      {/* Top Toolbar */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewTab}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>New Tab</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.js,.ts,.tsx,.jsx,.json,.html,.css,.py,.md,.csv,.xml,.yml,.yaml"
            onChange={handleOpenLocalFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadFile}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFind((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              showFind
                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Find & Replace</span>
          </button>

          {activeTab.language === 'json' && (
            <button
              type="button"
              onClick={handleFormatJson}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Prettify JSON
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveFeedback && (
            <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {saveFeedback}
            </span>
          )}

          <button
            type="button"
            onClick={handleSaveLocally}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save File</span>
          </button>
          <button
            type="button"
            onClick={() => setShowSavedPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Saved ({savedFiles.length})</span>
          </button>

          <select
            aria-label="Syntax language"
            value={activeTab.language}
            onChange={(e) => updateActiveTab({ language: e.target.value as Language })}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setWordWrap((w) => !w)}
            aria-label="Toggle word wrap"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              wordWrap
                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span>Wrap</span>
          </button>

          <CopyButton text={activeTab.content} label="Copy" variant="subtle" />
        </div>
      </div>

      {/* Local Saved Files Drawer */}
      {showSavedPanel && (
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>Saved Browser Code Files</span>
            <button
              type="button"
              onClick={() => setShowSavedPanel(false)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>
          {savedFiles.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No saved files yet. Click &ldquo;Save File&rdquo; to store the active tab in local browser storage.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {savedFiles.map((sf) => (
                <div
                  key={sf.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => openSavedFileInTab(sf)}
                    className="font-mono font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {sf.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSavedFile(sf)}
                    aria-label={`Delete ${sf.name}`}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Multi-Tab Strip */}
      <div className="flex items-center overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950 px-2 pt-2 gap-1">
        {tabs.map((tab) => {
          const isCurrent = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-lg text-xs border border-b-0 shrink-0 ${
                isCurrent
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 font-medium'
                  : 'bg-transparent border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {renamingId === tab.id ? (
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => {
                    const nextName = renameDraft.trim() || tab.name;
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.id === tab.id
                          ? {
                              ...t,
                              name: nextName,
                              language: detectLanguageFromFilename(nextName),
                            }
                          : t
                      )
                    );
                    setRenamingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="w-28 bg-slate-100 dark:bg-slate-800 rounded px-1.5 py-0.5 font-mono text-xs focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  onDoubleClick={() => {
                    setRenamingId(tab.id);
                    setRenameDraft(tab.name);
                  }}
                  title="Double-click to rename file"
                  className="font-mono whitespace-nowrap cursor-pointer"
                >
                  {tab.name}
                  {tab.dirty ? ' *' : ''}
                </button>
              )}

              <button
                type="button"
                onClick={() => handleCloseTab(tab.id)}
                aria-label={`Close ${tab.name}`}
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Find & Replace Bar */}
      {showFind && (
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleFindNext();
            }}
            placeholder="Find..."
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with..."
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer px-1">
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 text-indigo-600"
            />
            <span>Match case</span>
          </label>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 px-1">
            {findMatchCount} matches
          </span>
          <button
            type="button"
            onClick={handleFindNext}
            className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            Find Next
          </button>
          <button
            type="button"
            onClick={handleReplaceCurrent}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Replace className="w-3 h-3" />
            <span>Replace</span>
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
          >
            Replace All
          </button>
          <button
            type="button"
            onClick={() => setShowFind(false)}
            aria-label="Close find bar"
            className="ml-auto p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Editor Canvas with Line Numbers & Highlighting */}
      <div className="relative flex h-[480px] bg-white dark:bg-slate-950 font-mono overflow-hidden">
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          style={editorFontStyle}
          className="w-12 sm:w-14 shrink-0 py-4 pr-3 text-right select-none overflow-hidden bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 tabular-nums"
        >
          {lines.map((_, idx) => (
            <div
              key={idx}
              className={
                cursorInfo.line === idx + 1
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : ''
              }
            >
              {idx + 1}
            </div>
          ))}
        </div>

        {/* Highlighting + Textarea Stack */}
        <div className="relative flex-1 min-w-0 overflow-hidden">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            style={editorFontStyle}
            className={`absolute inset-0 m-0 p-4 font-mono pointer-events-none overflow-hidden text-slate-900 dark:text-slate-100 ${
              wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
          >
            {lines.map((line, i) => (
              <div key={i}>{highlightLine(line, activeTab.language)}</div>
            ))}
          </pre>

          <textarea
            ref={textareaRef}
            value={activeTab.content}
            maxLength={MAX_CODE_CONTENT}
            onChange={(e) => {
              updateActiveTab({ content: e.target.value, dirty: true });
              updateCursor();
            }}
            onScroll={syncScroll}
            onClick={updateCursor}
            onKeyUp={updateCursor}
            onKeyDown={handleEditorKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap={wordWrap ? 'soft' : 'off'}
            aria-label="Code editor"
            style={editorFontStyle}
            className={`relative z-10 w-full h-full m-0 p-4 font-mono bg-transparent text-transparent caret-indigo-600 dark:caret-indigo-400 resize-none focus:outline-none overflow-auto selection:bg-indigo-500/25 ${
              wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
          />
        </div>
      </div>

      {/* Editor Status Strip */}
      <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Ln {cursorInfo.line}, Col {cursorInfo.col}
          </span>
          <span>{lines.length} lines</span>
          <span>{activeTab.content.length.toLocaleString()} chars</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTabSize((s) => (s === 2 ? 4 : 2))}
            className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Spaces: {tabSize}
          </button>
          <select
            aria-label="Editor font size"
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value) as 12 | 13 | 14 | 16)}
            className="bg-transparent text-slate-600 dark:text-slate-300 focus:outline-none cursor-pointer"
          >
            <option value={12}>12px</option>
            <option value={13}>13px</option>
            <option value={14}>14px</option>
            <option value={16}>16px</option>
          </select>
          <span>UTF-8</span>
        </div>
      </div>
    </div>
  );
}
