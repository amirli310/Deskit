import {
  Bot,
  Check,
  Code2,
  CornerDownLeft,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  HardDrive,
  KeyRound,
  Loader2,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Replace,
  RotateCcw,
  Save,
  Search,
  Send,
  Square,
  Undo2,
  Wand2,
  WrapText,
  X,
} from 'lucide-react';
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  DEFAULT_OPENROUTER_MODEL,
  LS_OPENROUTER_KEY,
  LS_OPENROUTER_MODEL,
  fetchAllOpenRouterModels,
  readCachedModels,
  streamOpenRouterChat,
  type OpenRouterModel,
} from '../../lib/openrouter';
import { CopyButton } from '../CopyButton';
import { MarkdownMessage } from '../MarkdownMessage';
import { OpenRouterModelPicker } from '../OpenRouterModelPicker';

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

interface TextSelectionRange {
  start: number;
  end: number;
  text: string;
  startLine: number;
  endLine: number;
}

interface CoderChatMessage {
  role: 'user' | 'assistant';
  content: string;
  selectionSnippet?: string;
  model?: string;
}

type AiPanelMode = 'edit' | 'chat';
type AiTargetScope = 'selection' | 'file';

const TABS_STORAGE_KEY = 'deskkit-coder-tabs';
const ACTIVE_TAB_KEY = 'deskkit-coder-active-tab';
const SAVED_FILES_KEY = 'deskkit-local-code-files';
const CODER_AI_MODEL_KEY = 'deskkit-coder-ai-model';
const CODER_AI_CHATS_KEY = 'deskkit-coder-ai-chats';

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

const QUICK_AI_EDITS: { label: string; prompt: string }[] = [
  { label: 'Refactor', prompt: 'Refactor this code to be cleaner, more idiomatic, and easier to read.' },
  { label: 'Fix Bugs', prompt: 'Identify and fix any bugs, edge cases, or type errors in this code.' },
  { label: 'Add Types', prompt: 'Add clear TypeScript types or JSDoc type annotations.' },
  { label: 'Comments', prompt: 'Add concise, helpful comments explaining non-obvious logic.' },
  { label: 'Optimize', prompt: 'Optimize performance and remove redundant work while keeping behavior identical.' },
  { label: 'Write Tests', prompt: 'Write clean unit tests covering the main behavior and edge cases.' },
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

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```$/);
  if (fenceMatch) return fenceMatch[1];
  const openFenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\n([\s\S]*)$/);
  if (openFenceMatch) {
    return openFenceMatch[1].replace(/\n```$/, '');
  }
  return trimmed;
}

function extractFirstCodeBlock(raw: string): string {
  const match = raw.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```/);
  return match ? match[1] : raw.trim();
}

interface DiffLine {
  type: 'same' | 'add' | 'remove';
  text: string;
}

function buildSimpleLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.split('\n');
  const b = afterText.split('\n');
  // Fallback summary if very large
  if (a.length * b.length > 40000) {
    return [
      ...a.map((text) => ({ type: 'remove' as const, text })),
      ...b.map((text) => ({ type: 'add' as const, text })),
    ];
  }

  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0)
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'remove', text: a[i] });
      i++;
    } else {
      out.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < a.length) out.push({ type: 'remove', text: a[i++] });
  while (j < b.length) out.push({ type: 'add', text: b[j++] });
  return out;
}

const INITIAL_TABS: EditorTab[] = [
  {
    id: 'tab-1',
    name: 'example.js',
    language: 'javascript',
    content: `// Welcome to Coder — select any code and click "AI Coder" (or press Ctrl+I)\nfunction greet(name) {\n  const message = "Hello, " + name;\n  return message;\n}\n\nconsole.log(greet("World"));\n`,
  },
  {
    id: 'tab-2',
    name: 'notes.txt',
    language: 'plaintext',
    content: 'Use Tab to indent, Ctrl/Cmd+F to find and replace, or Ctrl/Cmd+I to edit with AI.\n',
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

function loadCoderAiChats(): Record<string, CoderChatMessage[]> {
  try {
    const raw = localStorage.getItem(CODER_AI_CHATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, CoderChatMessage[]>;
    }
  } catch {
    // ignore
  }
  return {};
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

  // Cursor & Selection position
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });
  const [selection, setSelection] = useState<TextSelectionRange>({
    start: 0,
    end: 0,
    text: '',
    startLine: 1,
    endLine: 1,
  });
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Local Saved Files panel
  const [savedFiles, setSavedFiles] = useState<LocalCodeFile[]>(loadSavedFiles);
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');

  // AI Coder Panel state (OpenRouter, saved locally)
  const [showAiPanel, setShowAiPanel] = useState<boolean>(true);
  const [aiMode, setAiMode] = useState<AiPanelMode>('edit');
  const [aiScope, setAiScope] = useState<AiTargetScope>('file');
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);
  const [showKeyText, setShowKeyText] = useState<boolean>(false);
  const [aiModel, setAiModel] = useState<string>(
    () =>
      localStorage.getItem(CODER_AI_MODEL_KEY) ||
      localStorage.getItem(LS_OPENROUTER_MODEL) ||
      DEFAULT_OPENROUTER_MODEL
  );
  const [models, setModels] = useState<OpenRouterModel[]>(() => readCachedModels());
  const [refreshingModels, setRefreshingModels] = useState<boolean>(false);

  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [proposedCode, setProposedCode] = useState<string>('');
  const [editTargetSnapshot, setEditTargetSnapshot] = useState<{
    tabId: string;
    scope: AiTargetScope;
    start: number;
    end: number;
    originalText: string;
  } | null>(null);
  const [lastUndoSnapshot, setLastUndoSnapshot] = useState<{
    tabId: string;
    content: string;
  } | null>(null);

  const [aiChatsByTab, setAiChatsByTab] = useState<Record<string, CoderChatMessage[]>>(
    loadCoderAiChats
  );
  const [streamingReply, setStreamingReply] = useState<string>('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiPromptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const activeChatMessages = useMemo(
    () => aiChatsByTab[activeTab.id] ?? [],
    [aiChatsByTab, activeTab.id]
  );

  // Persist open tabs, saved files, OpenRouter credentials, and Coder AI chats locally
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

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_KEY, apiKey);
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem(CODER_AI_MODEL_KEY, aiModel);
  }, [aiModel]);

  useEffect(() => {
    try {
      localStorage.setItem(CODER_AI_CHATS_KEY, JSON.stringify(aiChatsByTab));
    } catch {
      // ignore
    }
  }, [aiChatsByTab]);

  useEffect(() => {
    fetchAllOpenRouterModels(false)
      .then(setModels)
      .catch(() => {});
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChatMessages, streamingReply]);

  // Global Ctrl/Cmd+F (Find) and Ctrl/Cmd+I (AI Coder focus)
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowFind(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setShowAiPanel(true);
        requestAnimationFrame(() => aiPromptInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateActiveTab = useCallback(
    (patch: Partial<EditorTab>) => {
      setTabs((prev) =>
        prev.map((t) => (t.id === activeTab.id ? { ...t, ...patch } : t))
      );
    },
    [activeTab.id]
  );

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  const updateCursorAndSelection = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    const beforeStart = ta.value.slice(0, start);
    const beforeEnd = ta.value.slice(0, end);
    const startLines = beforeStart.split('\n');
    const endLines = beforeEnd.split('\n');
    const selectedText = ta.value.slice(start, end);

    setCursorInfo({
      line: startLines.length,
      col: startLines[startLines.length - 1].length + 1,
    });
    setSelection({
      start,
      end,
      text: selectedText,
      startLine: startLines.length,
      endLine: endLines.length,
    });

    if (selectedText.length > 0) {
      setAiScope('selection');
    } else if (aiScope === 'selection') {
      setAiScope('file');
    }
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
        updateCursorAndSelection();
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
          updateCursorAndSelection();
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
      updateCursorAndSelection();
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

  // AI Coder handlers
  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      setModels(await fetchAllOpenRouterModels(true));
    } catch {
      // keep existing cache
    } finally {
      setRefreshingModels(false);
    }
  };

  const runAiPrompt = async (promptOverride?: string, modeOverride?: AiPanelMode) => {
    const promptText = (promptOverride ?? aiPrompt).trim();
    const effectiveMode = modeOverride ?? aiMode;
    if (!promptText || aiBusy) return;

    setAiError('');
    if (!apiKey.trim()) {
      setShowKeyInput(true);
      setAiError('Add your OpenRouter API key below to run AI code generation.');
      return;
    }

    const hasSelection = selection.text.length > 0;
    const effectiveScope: AiTargetScope =
      effectiveMode === 'edit' && aiScope === 'selection' && hasSelection ? 'selection' : 'file';

    const targetCode =
      effectiveScope === 'selection' ? selection.text : activeTab.content;

    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiBusy(true);

    try {
      if (effectiveMode === 'edit') {
        setProposedCode('');
        setEditTargetSnapshot({
          tabId: activeTab.id,
          scope: effectiveScope,
          start: selection.start,
          end: selection.end,
          originalText: targetCode,
        });

        const systemInstruction =
          'You are an expert AI pair programmer embedded inside a code editor. Return ONLY the complete replacement code for the target snippet (or full updated file). Do NOT include explanations, prose, or markdown fences unless the target file itself is Markdown.';

        const userInstruction =
          effectiveScope === 'selection'
            ? [
                `File: ${activeTab.name} (${activeTab.language})`,
                `User request: ${promptText}`,
                '',
                `Full file context:\n\`\`\`${activeTab.language}\n${activeTab.content}\n\`\`\``,
                '',
                `Selected lines ${selection.startLine}-${selection.endLine} to rewrite/edit:\n\`\`\`${activeTab.language}\n${selection.text}\n\`\`\``,
                '',
                'Output ONLY the replacement code for the selected lines (matching indentation).',
              ].join('\n')
            : [
                `File: ${activeTab.name} (${activeTab.language})`,
                `Cursor at Ln ${cursorInfo.line}, Col ${cursorInfo.col}`,
                `User request: ${promptText}`,
                '',
                `Current file content:\n\`\`\`${activeTab.language}\n${activeTab.content}\n\`\`\``,
                '',
                'Output ONLY the updated full file content.',
              ].join('\n');

        const rawResult = await streamOpenRouterChat({
          apiKey,
          model: aiModel,
          temperature: 0.2,
          signal: controller.signal,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userInstruction },
          ],
          onToken: (partial) => setProposedCode(stripMarkdownFences(partial)),
        });

        setProposedCode(stripMarkdownFences(rawResult));
      } else {
        // Chat / Explain mode
        const userEntry: CoderChatMessage = {
          role: 'user',
          content: promptText,
          selectionSnippet: hasSelection ? selection.text : undefined,
        };
        const prevMessages = aiChatsByTab[activeTab.id] ?? [];
        const nextHistory = [...prevMessages, userEntry];

        setAiChatsByTab((prev) => ({ ...prev, [activeTab.id]: nextHistory }));
        setAiPrompt('');
        setStreamingReply('');

        const contextSnippet = hasSelection
          ? `Selected code (Ln ${selection.startLine}-${selection.endLine} in ${activeTab.name}):\n\`\`\`${activeTab.language}\n${selection.text}\n\`\`\``
          : `Current file (${activeTab.name}, ${activeTab.language}):\n\`\`\`${activeTab.language}\n${activeTab.content}\n\`\`\``;

        const apiMessages = [
          {
            role: 'system' as const,
            content:
              'You are an expert AI coding assistant inside DeskKit Coder. Give concise, practical answers with clean fenced code blocks.',
          },
          ...prevMessages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          {
            role: 'user' as const,
            content: `${contextSnippet}\n\nQuestion: ${promptText}`,
          },
        ];

        const fullReply = await streamOpenRouterChat({
          apiKey,
          model: aiModel,
          temperature: 0.4,
          signal: controller.signal,
          messages: apiMessages,
          onToken: (partial) => setStreamingReply(partial),
        });

        setAiChatsByTab((prev) => ({
          ...prev,
          [activeTab.id]: [
            ...(prev[activeTab.id] ?? nextHistory),
            { role: 'assistant', content: fullReply, model: aiModel },
          ],
        }));
        setStreamingReply('');
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setAiError(e instanceof Error ? e.message : 'AI request failed.');
    } finally {
      aiAbortRef.current = null;
      setAiBusy(false);
    }
  };

  const applyProposedEdit = (insertInsteadOfReplace = false) => {
    if (!editTargetSnapshot || !proposedCode) return;
    const targetTab = tabs.find((t) => t.id === editTargetSnapshot.tabId);
    if (!targetTab) return;

    setLastUndoSnapshot({ tabId: targetTab.id, content: targetTab.content });

    let nextContent = targetTab.content;
    let newCaretStart = 0;
    let newCaretEnd = 0;

    if (insertInsteadOfReplace) {
      const insertPos =
        editTargetSnapshot.scope === 'selection'
          ? editTargetSnapshot.end
          : targetTab.content.length;
      const prefix =
        insertPos > 0 && targetTab.content[insertPos - 1] !== '\n' ? '\n' : '';
      nextContent =
        targetTab.content.slice(0, insertPos) +
        prefix +
        proposedCode +
        targetTab.content.slice(insertPos);
      newCaretStart = insertPos + prefix.length;
      newCaretEnd = newCaretStart + proposedCode.length;
    } else if (editTargetSnapshot.scope === 'selection') {
      nextContent =
        targetTab.content.slice(0, editTargetSnapshot.start) +
        proposedCode +
        targetTab.content.slice(editTargetSnapshot.end);
      newCaretStart = editTargetSnapshot.start;
      newCaretEnd = editTargetSnapshot.start + proposedCode.length;
    } else {
      nextContent = proposedCode;
      newCaretStart = 0;
      newCaretEnd = proposedCode.length;
    }

    setTabs((prev) =>
      prev.map((t) =>
        t.id === targetTab.id ? { ...t, content: nextContent.slice(0, MAX_CODE_CONTENT), dirty: true } : t
      )
    );
    setProposedCode('');
    setEditTargetSnapshot(null);
    setSaveFeedback('Applied AI edit');
    window.setTimeout(() => setSaveFeedback(''), 2000);

    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta && targetTab.id === activeTab.id) {
        ta.focus();
        ta.setSelectionRange(newCaretStart, newCaretEnd);
        updateCursorAndSelection();
      }
    });
  };

  const applyChatCodeToEditor = (rawReply: string) => {
    const code = extractFirstCodeBlock(rawReply);
    if (!code) return;
    setLastUndoSnapshot({ tabId: activeTab.id, content: activeTab.content });

    const hasSelection = selection.text.length > 0;
    const start = hasSelection ? selection.start : cursorInfo.line > 0 ? (textareaRef.current?.selectionStart ?? activeTab.content.length) : activeTab.content.length;
    const end = hasSelection ? selection.end : start;

    const next = activeTab.content.slice(0, start) + code + activeTab.content.slice(end);
    updateActiveTab({ content: next.slice(0, MAX_CODE_CONTENT), dirty: true });
    setSaveFeedback(hasSelection ? 'Replaced selection' : 'Inserted into editor');
    window.setTimeout(() => setSaveFeedback(''), 2000);
  };

  const revertLastAiEdit = () => {
    if (!lastUndoSnapshot) return;
    setTabs((prev) =>
      prev.map((t) =>
        t.id === lastUndoSnapshot.tabId
          ? { ...t, content: lastUndoSnapshot.content, dirty: true }
          : t
      )
    );
    setLastUndoSnapshot(null);
    setSaveFeedback('Reverted AI edit');
    window.setTimeout(() => setSaveFeedback(''), 2000);
  };

  const diffLines = useMemo(() => {
    if (!editTargetSnapshot || !proposedCode) return [];
    return buildSimpleLineDiff(editTargetSnapshot.originalText, proposedCode);
  }, [editTargetSnapshot, proposedCode]);

  const lines = useMemo(() => activeTab.content.split('\n'), [activeTab.content]);

  const editorFontStyle = {
    fontSize: `${fontSize}px`,
    lineHeight: '22px',
  };

  const hasSelection = selection.text.length > 0;

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 gap-4 items-start ${showAiPanel ? 'xl:grid-cols-[minmax(0,1fr)_390px]' : ''}`}>
        {/* Left/Main Code Editor Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col min-w-0">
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
                <span>Find</span>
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save</span>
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

              <button
                type="button"
                onClick={() => setShowAiPanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  showAiPanel
                    ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {showAiPanel ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
                <span>AI Coder</span>
              </button>
            </div>
          </div>

          {/* Local Saved Files Drawer */}
          {showSavedPanel && (
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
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
                  No saved files yet. Click &ldquo;Save&rdquo; to store the active tab in local browser storage.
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
          <div className="relative flex h-[540px] bg-white dark:bg-slate-950 font-mono overflow-hidden">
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
                  updateCursorAndSelection();
                }}
                onScroll={syncScroll}
                onClick={updateCursorAndSelection}
                onSelect={updateCursorAndSelection}
                onKeyUp={updateCursorAndSelection}
                onMouseUp={updateCursorAndSelection}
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
              {hasSelection && (
                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                  Selected: Ln {selection.startLine}–{selection.endLine} ({selection.text.length} chars)
                </span>
              )}
              <span>{lines.length} lines</span>
              <span>{activeTab.content.length.toLocaleString()} chars</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-slate-400">Ctrl/Cmd+I AI</span>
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

        {/* Right AI Code Assistant / Inline Editor Panel */}
        {showAiPanel && (
          <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
            {/* AI Header & Mode Switch */}
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Code2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>AI Code Editor</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {lastUndoSnapshot && lastUndoSnapshot.tabId === activeTab.id && (
                    <button
                      type="button"
                      onClick={revertLastAiEdit}
                      title="Revert last applied AI edit"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>Revert</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowKeyInput((v) => !v)}
                    title="OpenRouter API Key"
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                      !apiKey.trim() || showKeyInput
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{apiKey.trim() ? 'Key' : 'Add Key'}</span>
                  </button>
                </div>
              </div>

              {/* OpenRouter Model Picker (All Models Selectable) */}
              <OpenRouterModelPicker
                models={models}
                selectedModelId={aiModel}
                onSelectModel={setAiModel}
                onRefreshCatalog={() => void handleRefreshModels()}
                refreshing={refreshingModels}
                compact
              />

              {/* Mode Tabs: Edit Code vs Ask AI */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setAiMode('edit')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md cursor-pointer ${
                    aiMode === 'edit'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Edit Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiMode('chat')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md cursor-pointer ${
                    aiMode === 'chat'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Ask AI</span>
                </button>
              </div>
            </div>

            {/* Inline OpenRouter Key Input */}
            {(showKeyInput || !apiKey.trim()) && (
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  <span>OpenRouter API Key (saved locally)</span>
                  <a
                    href="https://openrouter.ai/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Get free key
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type={showKeyText ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setAiError('');
                    }}
                    placeholder="sk-or-v1-..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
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
              </div>
            )}

            {/* Target Scope & Selected Code Preview */}
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Context target
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-slate-950">
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => setAiScope('selection')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer disabled:opacity-40 ${
                      hasSelection && aiScope === 'selection'
                        ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {hasSelection
                      ? `Selection (Ln ${selection.startLine}–${selection.endLine})`
                      : 'No selection'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiScope('file')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                      !hasSelection || aiScope === 'file'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Full File
                  </button>
                </div>
              </div>

              {hasSelection && (
                <pre className="max-h-20 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-all">
                  {selection.text.slice(0, 400)}
                  {selection.text.length > 400 ? '\n...' : ''}
                </pre>
              )}
            </div>

            {/* Body: Edit Mode Diff/Actions OR Chat Thread */}
            {aiMode === 'edit' ? (
              <div className="p-3.5 space-y-3 flex-1 overflow-y-auto max-h-[380px]">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Quick AI actions
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_AI_EDITS.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        disabled={aiBusy}
                        onClick={() => {
                          setAiPrompt(action.prompt);
                          void runAiPrompt(action.prompt, 'edit');
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-300 disabled:opacity-40 cursor-pointer"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </div>

                {proposedCode ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {aiBusy ? 'Generating edit...' : 'Proposed Diff Preview'}
                      </span>
                      {!aiBusy && (
                        <button
                          type="button"
                          onClick={() => void runAiPrompt(undefined, 'edit')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>

                    <div className="max-h-60 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-[11px] font-mono leading-relaxed">
                      {diffLines.map((dl, idx) => (
                        <div
                          key={idx}
                          className={`px-2.5 py-0.5 whitespace-pre-wrap break-all ${
                            dl.type === 'add'
                              ? 'bg-emerald-950/60 text-emerald-300'
                              : dl.type === 'remove'
                                ? 'bg-rose-950/60 text-rose-300 line-through opacity-80'
                                : 'text-slate-300'
                          }`}
                        >
                          <span className="inline-block w-4 select-none opacity-60">
                            {dl.type === 'add' ? '+' : dl.type === 'remove' ? '-' : ' '}
                          </span>
                          {dl.text || ' '}
                        </div>
                      ))}
                    </div>

                    {!aiBusy && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => applyProposedEdit(false)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {editTargetSnapshot?.scope === 'selection'
                              ? 'Apply to Selection'
                              : 'Apply to File'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => applyProposedEdit(true)}
                          className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Insert
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProposedCode('');
                            setEditTargetSnapshot(null);
                          }}
                          className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Discard
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    Highlight any function or lines in the editor (or edit the whole file), type what you want changed below, and review the diff before applying.
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3.5 space-y-3 flex-1 overflow-y-auto max-h-[380px]">
                {activeChatMessages.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Chat saved locally for {activeTab.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAiChatsByTab((prev) => {
                          const next = { ...prev };
                          delete next[activeTab.id];
                          return next;
                        })
                      }
                      className="hover:text-rose-500 cursor-pointer"
                    >
                      Clear chat
                    </button>
                  </div>
                )}

                {activeChatMessages.length === 0 && !aiBusy ? (
                  <div className="py-6 text-center space-y-2">
                    <Bot className="w-6 h-6 mx-auto text-slate-400" />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Ask questions about your selected code or file. Code replies can be applied directly into the editor.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeChatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg p-3 text-xs ${
                          msg.role === 'user'
                            ? 'bg-indigo-600 text-white ml-6'
                            : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 mr-2'
                        }`}
                      >
                        {msg.selectionSnippet && (
                          <div className="mb-1.5 text-[10px] font-mono opacity-80 truncate">
                            Selected snippet ({msg.selectionSnippet.length} chars)
                          </div>
                        )}
                        {msg.role === 'assistant' ? (
                          <>
                            <MarkdownMessage content={msg.content} />
                            {msg.content.includes('```') && (
                              <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end">
                                <button
                                  type="button"
                                  onClick={() => applyChatCodeToEditor(msg.content)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                                >
                                  <CornerDownLeft className="w-3 h-3" />
                                  <span>{hasSelection ? 'Replace Selection' : 'Insert Code'}</span>
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="whitespace-pre-wrap">{msg.content}</div>
                        )}
                      </div>
                    ))}

                    {aiBusy && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs mr-2">
                        {streamingReply ? (
                          <MarkdownMessage content={streamingReply} />
                        ) : (
                          <div className="flex items-center gap-2 text-slate-500">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Thinking...</span>
                          </div>
                        )}
                      </div>
                    )}
                    <div ref={chatBottomRef} />
                  </div>
                )}
              </div>
            )}

            {aiError && (
              <div className="mx-3.5 mb-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                {aiError}
              </div>
            )}

            {/* AI Prompt Input Bar */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
              <div className="flex items-end gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 focus-within:border-indigo-500">
                <textarea
                  ref={aiPromptInputRef}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void runAiPrompt();
                    }
                  }}
                  placeholder={
                    aiMode === 'edit'
                      ? hasSelection
                        ? 'Describe how to edit selected code...'
                        : 'Describe code to generate or edit...'
                      : 'Ask about selected code or file...'
                  }
                  rows={2}
                  className="flex-1 resize-none bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                />

                {aiBusy ? (
                  <button
                    type="button"
                    onClick={() => {
                      aiAbortRef.current?.abort();
                      setAiBusy(false);
                    }}
                    title="Stop generation"
                    className="p-2 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runAiPrompt()}
                    disabled={!aiPrompt.trim()}
                    title="Run AI prompt"
                    className="p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 flex justify-between">
                <span>Enter to run · Shift+Enter newline</span>
                <span>OpenRouter Local</span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
