import {
  Bot,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  ImagePlus,
  KeyRound,
  Loader2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
} from 'react';
import {
  DEFAULT_OPENROUTER_MODEL,
  LS_OPENROUTER_KEY,
  LS_OPENROUTER_MODEL,
  LS_OPENROUTER_SYSTEM_PROMPT,
  LS_OPENROUTER_TEMP,
  fetchAllOpenRouterModels,
  formatContextLength,
  formatModelPrice,
  isFreeModel,
  isVisionModel,
  readCachedModels,
  streamOpenRouterChat,
  verifyOpenRouterKey,
  type OpenRouterModel,
  type OpenRouterRequestMessage,
} from '../../lib/openrouter';
import { MarkdownMessage } from '../MarkdownMessage';
import { OpenRouterModelPicker } from '../OpenRouterModelPicker';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  imageData?: string;
  imageName?: string;
  model?: string;
}

interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  model: string;
  pinned?: boolean;
  messages: ChatMessage[];
}

const DB_NAME = 'deskkit-local-ai';
const STORE_NAME = 'conversations';
const LS_DRAFT = 'deskkit-ai-draft';

const STARTER_PROMPTS: { label: string; prompt: string; hint: string }[] = [
  { label: 'Write & Draft', prompt: 'Write a clear, engaging text about:', hint: 'Emails, essays, announcements' },
  { label: 'Summarize', prompt: 'Summarize the following text into crisp key points:', hint: 'Articles, notes, transcripts' },
  { label: 'Translate', prompt: 'Translate the following text accurately while keeping tone natural:', hint: 'Any language pair' },
  { label: 'Explain Concept', prompt: 'Explain this topic in simple terms with a practical example:', hint: 'Clear breakdowns' },
  { label: 'Code & Debug', prompt: 'Help me write, review, or debug code for this task:', hint: 'Bugs, refactors, scripts' },
  { label: 'Polish Writing', prompt: 'Rewrite and improve clarity and grammar while preserving meaning:', hint: 'Tighter prose' },
];

const SYSTEM_PRESETS: { id: string; label: string; prompt: string }[] = [
  { id: 'default', label: 'Balanced', prompt: '' },
  {
    id: 'concise',
    label: 'Concise',
    prompt: 'Be concise, direct, and factual. Use short bullet points when helpful.',
  },
  {
    id: 'coder',
    label: 'Developer',
    prompt: 'Act as a senior software engineer. Provide clean, idiomatic code with brief explanations.',
  },
  {
    id: 'writer',
    label: 'Editor',
    prompt: 'Act as a thoughtful editor. Improve clarity, flow, and structure without fluff.',
  },
  {
    id: 'translator',
    label: 'Translator',
    prompt: 'Translate naturally into the requested target language while preserving tone and idioms.',
  },
];

let dbPromise: Promise<IDBDatabase> | undefined;

function openDB(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function getAllChats(): Promise<Conversation[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result as Conversation[]) ?? [];
      items.sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

async function saveChatToDB(chat: Conversation): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(chat);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteChatFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearAllChatsFromDB(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function makeId(): string {
  return crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AIAssistantTool() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [model, setModel] = useState(
    () => localStorage.getItem(LS_OPENROUTER_MODEL) || DEFAULT_OPENROUTER_MODEL
  );
  const [systemPrompt, setSystemPrompt] = useState(
    () => localStorage.getItem(LS_OPENROUTER_SYSTEM_PROMPT) || ''
  );
  const [temperature, setTemperature] = useState(() => {
    const stored = Number(localStorage.getItem(LS_OPENROUTER_TEMP));
    return Number.isFinite(stored) && stored >= 0 && stored <= 2 ? stored : 0.7;
  });

  const [models, setModels] = useState<OpenRouterModel[]>(() => readCachedModels());
  const [refreshingModels, setRefreshingModels] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string>('');
  const [checkingKey, setCheckingKey] = useState(false);

  const [draft, setDraft] = useState(() => localStorage.getItem(LS_DRAFT) || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chats, setChats] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const [query, setQuery] = useState('');

  const [copiedMsgIdx, setCopiedMsgIdx] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshChats = useCallback(async () => {
    try {
      setChats(await getAllChats());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load local chat history.');
    }
  }, []);

  const loadModelsCatalog = useCallback(async (force = false) => {
    setRefreshingModels(true);
    try {
      const list = await fetchAllOpenRouterModels(force);
      setModels(list);
    } catch {
      // keep cached/fallback models silently
    } finally {
      setRefreshingModels(false);
    }
  }, []);

  useEffect(() => {
    void refreshChats();
    void loadModelsCatalog(false);
  }, [refreshChats, loadModelsCatalog]);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_KEY, apiKey);
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_MODEL, model);
  }, [model]);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_SYSTEM_PROMPT, systemPrompt);
  }, [systemPrompt]);

  useEffect(() => {
    localStorage.setItem(LS_OPENROUTER_TEMP, String(temperature));
  }, [temperature]);

  useEffect(() => {
    localStorage.setItem(LS_DRAFT, draft);
  }, [draft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, busy]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectedModelMeta = useMemo(
    () => models.find((m) => m.id === model) ?? null,
    [models, model]
  );

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [chats, query]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeId) ?? null,
    [chats, activeId]
  );

  const handleVerifyKey = async () => {
    if (!apiKey.trim()) {
      setKeyStatus('Enter an OpenRouter key first.');
      return;
    }
    setCheckingKey(true);
    setKeyStatus('');
    try {
      const info = await verifyOpenRouterKey(apiKey);
      const tier = info.isFreeTier ? 'Free tier' : 'Credits active';
      const remaining =
        info.limitRemaining !== null && info.limitRemaining !== undefined
          ? ` · Remaining limit: $${info.limitRemaining.toFixed(4)}`
          : '';
      setKeyStatus(`Verified (${info.label || 'OpenRouter Key'} · ${tier}${remaining})`);
    } catch (e) {
      setKeyStatus(e instanceof Error ? e.message : 'Verification failed.');
    } finally {
      setCheckingKey(false);
    }
  };

  const newChat = () => {
    if (busy) {
      abortRef.current?.abort();
      setBusy(false);
      setStreamingContent('');
    }
    setActiveId(null);
    setMessages([]);
    setDraft('');
    setImage(null);
    setError('');
  };

  const openChat = (c: Conversation) => {
    if (busy) {
      abortRef.current?.abort();
      setBusy(false);
      setStreamingContent('');
    }
    setActiveId(c.id);
    setMessages(c.messages);
    if (c.model) setModel(c.model);
    setImage(null);
    setError('');
  };

  const togglePinChat = async (c: Conversation) => {
    const updated: Conversation = { ...c, pinned: !c.pinned };
    await saveChatToDB(updated);
    await refreshChats();
  };

  const commitRenameChat = async (c: Conversation) => {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== c.title) {
      await saveChatToDB({ ...c, title: trimmed });
      await refreshChats();
    }
    setRenamingId(null);
  };

  const handleDeleteChat = async (id: string) => {
    try {
      await deleteChatFromDB(id);
      if (activeId === id) newChat();
      setConfirmDeleteId(null);
      await refreshChats();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed.');
    }
  };

  const handleClearAllChats = async () => {
    try {
      await clearAllChatsFromDB();
      newChat();
      setConfirmClearAll(false);
      await refreshChats();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Clear failed.');
    }
  };

  const exportChatsJson = () => {
    const blob = new Blob(
      [JSON.stringify({ version: 2, exportedAt: Date.now(), conversations: chats }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deskkit-ai-chats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportActiveChatMarkdown = () => {
    if (messages.length === 0) return;
    const title = activeChat?.title || 'DeskKit AI Chat';
    const md = [
      `# ${title}`,
      `Model: ${model}`,
      `Exported: ${new Date().toLocaleString()}`,
      '',
      ...messages.map((m) => {
        const heading = m.role === 'user' ? '## User' : `## Assistant (${m.model || model})`;
        return `${heading}\n\n${m.content}\n`;
      }),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 40) || 'chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importChatsJson = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { conversations?: Conversation[] };
      if (!Array.isArray(data.conversations)) {
        throw new Error('Invalid DeskKit AI backup file.');
      }
      for (const c of data.conversations) {
        if (c?.id && Array.isArray(c.messages)) {
          await saveChatToDB(c);
        }
      }
      await refreshChats();
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const runCompletion = async (historyForSend: ChatMessage[], existingChatId: string | null) => {
    if (!apiKey.trim()) {
      setShowSettings(true);
      setError('Add your OpenRouter API key first to start chatting.');
      return;
    }

    const now = Date.now();
    const id = existingChatId || makeId();
    const existing = chats.find((c) => c.id === id);
    const firstUserText = historyForSend.find((m) => m.role === 'user')?.content ?? '';
    const chat: Conversation = {
      id,
      title: existing?.title || firstUserText.slice(0, 56) || 'Image conversation',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      pinned: existing?.pinned,
      model,
      messages: historyForSend,
    };

    setActiveId(id);
    setMessages(historyForSend);
    setError('');
    setBusy(true);
    setStreamingContent('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await saveChatToDB(chat);
      await refreshChats();

      const payloadMessages: OpenRouterRequestMessage[] = [];
      if (systemPrompt.trim()) {
        payloadMessages.push({ role: 'system', content: systemPrompt.trim() });
      }
      for (const m of historyForSend) {
        if (m.role === 'user' && m.imageData) {
          payloadMessages.push({
            role: 'user',
            content: [
              { type: 'text', text: m.content },
              { type: 'image_url', image_url: { url: m.imageData } },
            ],
          });
        } else {
          payloadMessages.push({ role: m.role, content: m.content });
        }
      }

      const fullAnswer = await streamOpenRouterChat({
        apiKey,
        model,
        messages: payloadMessages,
        temperature,
        signal: controller.signal,
        onToken: (text) => setStreamingContent(text),
      });

      const finished: Conversation = {
        ...chat,
        updatedAt: Date.now(),
        model,
        messages: [
          ...historyForSend,
          { role: 'assistant', content: fullAnswer, model },
        ],
      };

      await saveChatToDB(finished);
      setMessages(finished.messages);
      setStreamingContent('');
      await refreshChats();
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        if (streamingContent.trim()) {
          const partial: Conversation = {
            ...chat,
            updatedAt: Date.now(),
            model,
            messages: [
              ...historyForSend,
              { role: 'assistant', content: streamingContent, model },
            ],
          };
          await saveChatToDB(partial).catch(() => {});
          setMessages(partial.messages);
          await refreshChats();
        }
        setStreamingContent('');
        return;
      }
      setError(e instanceof Error ? e.message : 'Request failed.');
      await saveChatToDB(chat).catch(() => {});
      await refreshChats();
    } finally {
      abortRef.current = null;
      setBusy(false);
      setStreamingContent('');
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? draft).trim();
    if ((!text && !image) || busy) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: text || 'Please analyze this image.',
      ...(image ? { imageData: image.dataUrl, imageName: image.name } : {}),
    };

    const nextMessages = [...messages, userMsg];
    setDraft('');
    setImage(null);
    await runCompletion(nextMessages, activeId);
  };

  const handleRegenerate = async () => {
    if (busy || messages.length === 0) return;
    const trimmed =
      messages[messages.length - 1].role === 'assistant' ? messages.slice(0, -1) : messages;
    if (trimmed.length === 0) return;
    await runCompletion(trimmed, activeId);
  };

  const handleEditUserMessage = (idx: number) => {
    if (busy) return;
    const target = messages[idx];
    if (!target || target.role !== 'user') return;
    setDraft(target.content);
    if (target.imageData) {
      setImage({ dataUrl: target.imageData, name: target.imageName || 'image.png' });
    }
    setMessages(messages.slice(0, idx));
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleAttachImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImage({ dataUrl: String(reader.result || ''), name: file.name || 'image.png' });
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: ReactClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    const file = imgItem?.getAsFile();
    if (file) {
      e.preventDefault();
      handleAttachImage(file);
    }
  };

  const handleCopyMessage = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgIdx(idx);
      window.setTimeout(() => setCopiedMsgIdx((cur) => (cur === idx ? null : cur)), 1500);
    } catch {
      // ignore
    }
  };

  const modelPriceLabel = selectedModelMeta
    ? formatModelPrice(selectedModelMeta)
    : model.endsWith(':free') || model === DEFAULT_OPENROUTER_MODEL
      ? 'Free'
      : 'Custom';
  const modelCtxLabel = formatContextLength(selectedModelMeta?.context_length);
  const modelSupportsVision = selectedModelMeta ? isVisionModel(selectedModelMeta) : true;
  const modelIsFree = selectedModelMeta
    ? isFreeModel(selectedModelMeta)
    : model.endsWith(':free') || model === DEFAULT_OPENROUTER_MODEL;

  return (
    <div className="space-y-4">
      {/* Top Workspace Control Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                OpenRouter AI Workspace
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span className={modelIsFree ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                  {modelPriceLabel}
                </span>
                {modelCtxLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{modelCtxLabel}</span>
                  </>
                )}
                {modelSupportsVision && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Vision ready</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Saved locally</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <OpenRouterModelPicker
              models={models}
              selectedModelId={model}
              onSelectModel={setModel}
              onRefreshCatalog={() => void loadModelsCatalog(true)}
              refreshing={refreshingModels}
            />

            <button
              type="button"
              onClick={newChat}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
                showSettings || !apiKey.trim()
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{apiKey.trim() ? 'API & Settings' : 'Add API Key'}</span>
            </button>
          </div>
        </div>

        {/* Inline Key Prompt when missing & settings collapsed */}
        {!apiKey.trim() && !showSettings && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Use free or paid OpenRouter models with your own API key. Keys and chats stay saved locally on your device.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Get Free OpenRouter Key
              </a>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
              >
                Paste Key
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Expandable API & Model Settings */}
      {showSettings && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>OpenRouter API & Local Preferences</span>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              aria-label="Close settings"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* API Key Column */}
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                OpenRouter API Key (auto-saved locally in browser)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setKeyStatus('');
                  }}
                  placeholder="sk-or-v1-..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => void handleVerifyKey()}
                  disabled={checkingKey || !apiKey.trim()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  {checkingKey ? 'Checking...' : 'Verify Key'}
                </button>
                <a
                  href="https://openrouter.ai/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                >
                  Create free OpenRouter key
                </a>
                {apiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setApiKey('');
                      setKeyStatus('');
                      localStorage.removeItem(LS_OPENROUTER_KEY);
                    }}
                    className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Remove key
                  </button>
                )}
              </div>

              {keyStatus && (
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {keyStatus}
                </p>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Stored strictly in your browser&apos;s localStorage. Requests go directly from your browser to OpenRouter — DeskKit has no backend or telemetry.
              </p>
            </div>

            {/* System Prompt & Temperature Column */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>System Instructions & Temperature</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {SYSTEM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSystemPrompt(preset.prompt)}
                      className={`px-2 py-1 text-[11px] rounded-md border cursor-pointer ${
                        systemPrompt === preset.prompt
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-medium'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={2}
                placeholder="Optional system prompt saved locally across sessions..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
              />

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Creativity (Temperature)</span>
                  <span className="font-mono tabular-nums">{temperature.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-4 items-start">
        {/* Local History Sidebar */}
        <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Saved Chats ({chats.length})
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={exportChatsJson}
                disabled={chats.length === 0}
                title="Export all local chats (JSON)"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                title="Import chats backup (JSON)"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
              </button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void importChatsJson(e.target.files?.[0])}
              />
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search local history..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1 max-h-[430px] overflow-y-auto pr-0.5">
            {filteredChats.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {chats.length === 0 ? 'No saved conversations yet.' : 'No matching conversations.'}
              </p>
            ) : (
              filteredChats.map((c) => {
                const isActive = activeId === c.id;
                const isConfirming = confirmDeleteId === c.id;

                return (
                  <div
                    key={c.id}
                    className={`group rounded-lg border px-2.5 py-2 transition-colors ${
                      isActive
                        ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {renamingId === c.id ? (
                      <input
                        type="text"
                        value={renameDraft}
                        autoFocus
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => void commitRenameChat(c)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRenameChat(c);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        className="w-full px-2 py-1 text-xs rounded border border-indigo-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                    ) : (
                      <div className="flex items-start justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => openChat(c)}
                          className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                        >
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {c.title}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 truncate">
                            {c.messages.length} msgs · {new Date(c.updatedAt).toLocaleDateString()}
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void togglePinChat(c)}
                            title={c.pinned ? 'Unpin conversation' : 'Pin conversation'}
                            className={`p-1 rounded cursor-pointer ${
                              c.pinned
                                ? 'text-amber-500 dark:text-amber-400'
                                : 'text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 hover:text-slate-600 dark:hover:text-slate-300'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(c.id);
                              setRenameDraft(c.title);
                            }}
                            title="Rename conversation"
                            className="p-1 rounded text-slate-400 opacity-0 group-hover:opacity-100 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          {isConfirming ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteChat(c.id)}
                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-600 text-white cursor-pointer"
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(c.id)}
                              title="Delete conversation"
                              className="p-1 rounded text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span>Stored in IndexedDB</span>
            {chats.length > 0 && (
              confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleClearAllChats()}
                    className="text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="text-slate-500 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="hover:text-rose-500 cursor-pointer"
                >
                  Clear all
                </button>
              )
            )}
          </div>
        </aside>

        {/* Main Chat Surface */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          {/* Active Conversation Header */}
          {messages.length > 0 && (
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {activeChat?.title || 'Current Conversation'}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={exportActiveChatMarkdown}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Export .md</span>
                </button>
              </div>
            </div>
          )}

          {/* Empty State or Message List */}
          {messages.length === 0 && !busy ? (
            <div className="p-6 sm:p-10 text-center space-y-6">
              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                  Start a local AI conversation
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  Select any free or paid OpenRouter model above, paste images directly into your prompt, and keep every thread saved locally in your browser.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-w-3xl mx-auto text-left">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setDraft(`${item.prompt} `)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-white dark:hover:bg-slate-900 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.hint}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 sm:p-6 space-y-5 min-h-[340px] max-h-[60vh] overflow-y-auto">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {m.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`group max-w-[88%] rounded-xl px-4 py-3 ${
                      m.role === 'user'
                        ? 'bg-indigo-600 text-white text-sm whitespace-pre-wrap break-words leading-relaxed'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {m.imageData && (
                      <img
                        src={m.imageData}
                        alt={m.imageName || 'Attached image'}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-64 rounded-lg mb-2 object-contain"
                      />
                    )}

                    {m.role === 'assistant' ? (
                      <MarkdownMessage content={m.content} />
                    ) : (
                      m.content
                    )}

                    <div
                      className={`mt-2 flex flex-wrap items-center gap-2 text-[11px] ${
                        m.role === 'user'
                          ? 'justify-end text-indigo-100'
                          : 'justify-between text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {m.role === 'assistant' && (
                        <span className="font-mono truncate max-w-[220px]">
                          {m.model || model}
                        </span>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(m.content, i)}
                          className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          {copiedMsgIdx === i ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {m.role === 'user' && !busy && (
                          <button
                            type="button"
                            onClick={() => handleEditUserMessage(i)}
                            className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                        {m.role === 'assistant' && i === messages.length - 1 && !busy && (
                          <button
                            type="button"
                            onClick={() => void handleRegenerate()}
                            className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Live Streaming Assistant Bubble */}
              {busy && (
                <div className="flex gap-3 justify-start">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="max-w-[88%] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-slate-900 dark:text-slate-100">
                    {streamingContent ? (
                      <MarkdownMessage content={streamingContent} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Connecting to {model}...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mx-4 mb-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError('')}
                className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {image && (
            <div className="mx-4 mb-2 flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 text-xs">
              <img
                src={image.dataUrl}
                alt={image.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded object-cover shrink-0"
              />
              <span className="truncate flex-1 font-medium text-slate-700 dark:text-slate-200">
                {image.name}
              </span>
              {!modelSupportsVision && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Switch to a Vision model for images
                </span>
              )}
              <button
                type="button"
                onClick={() => setImage(null)}
                aria-label="Remove attached image"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Message Composer */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-3 sm:p-4 space-y-2">
            <div className="flex items-end gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 focus-within:border-indigo-500">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleAttachImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                title="Attach image for vision models"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>

              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Ask anything, paste code, or drop/paste an image..."
                rows={2}
                className="flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />

              {busy ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop generating"
                  className="p-2.5 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!draft.trim() && !image}
                  title="Send message"
                  className="p-2.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
              <span>Enter to send · Shift+Enter for new line · Ctrl/Cmd+V to paste images</span>
              <span>Saved 100% locally in your browser</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
