import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, ChevronDown, ImagePlus, KeyRound, Loader2, MessageSquare, Send, Settings2, Sparkles, Trash2, X } from 'lucide-react';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type Model = { id: string; name?: string; description?: string; pricing?: { prompt?: string; completion?: string }; context_length?: number };

const API = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'openrouter/free';
const STARTERS = [
  ['✍️', 'Write', 'Write a clear, engaging text about:'],
  ['📝', 'Summarize', 'Summarize the following text into key points:'],
  ['🌍', 'Translate', 'Translate the following text into Persian:'],
  ['💡', 'Explain', 'Explain this in simple terms with examples:'],
  ['💻', 'Code', 'Help me write or debug code for this request:'],
  ['✨', 'Improve', 'Rewrite and improve this text while preserving its meaning:'],
];

export function AIAssistantTool() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('deskkit-openrouter-key') || '');
  const [model, setModel] = useState(() => localStorage.getItem('deskkit-openrouter-model') || DEFAULT_MODEL);
  const [models, setModels] = useState<Model[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState<{ data: string; type: string; name: string } | null>(null);
  const [showModelList, setShowModelList] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(API + '/models')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => {
        const free = (data.data || []).filter((m: Model) =>
          Number(m.pricing?.prompt || 1) === 0 && Number(m.pricing?.completion || 1) === 0
        ).sort((a: Model, b: Model) => (a.name || a.id).localeCompare(b.name || b.id));
        setModels(free);
      }).catch(() => setModels([]));
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);
  useEffect(() => { localStorage.setItem('deskkit-openrouter-key', apiKey); }, [apiKey]);
  useEffect(() => { localStorage.setItem('deskkit-openrouter-model', model); }, [model]);

  const selectedModel = useMemo(() => models.find(m => m.id === model), [models, model]);

  const send = async (override?: string) => {
    const text = (override ?? draft).trim();
    if ((!text && !image) || busy) return;
    if (!apiKey.trim()) { setShowSettings(true); setError('Add your OpenRouter API key in AI settings first.'); return; }
    const userMessage: ChatMessage = { role: 'user', content: text || 'Please analyze this image.' };
    const next = [...messages, userMessage];
    setMessages(next); setDraft(''); setError(''); setBusy(true);
    const content: any[] = [{ type: 'text', text: userMessage.content }];
    if (image) content.push({ type: 'image_url', image_url: { url: `data:${image.type};base64,${image.data}` } });
    try {
      const response = await fetch(API + '/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey.trim()}`, 'Content-Type': 'application/json', 'HTTP-Referer': window.location.origin, 'X-Title': 'DeskKit AI' },
        body: JSON.stringify({
          model,
          messages: [...messages.map(m => ({ role: m.role, content: m.content })), { role: 'user', content: image ? content : userMessage.content }],
          temperature: 0.7,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || `Request failed (${response.status})`);
      const answer = data.choices?.[0]?.message?.content;
      if (!answer) throw new Error('The model returned an empty response.');
      setMessages(prev => [...prev, { role: 'assistant', content: typeof answer === 'string' ? answer : JSON.stringify(answer) }]);
      setImage(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Check your key, model, and connection.');
      setMessages(prev => prev.filter((_, i) => i !== prev.length - 1 || prev[i]?.role !== 'user'));
    } finally { setBusy(false); }
  };

  const chooseStarter = (prompt: string) => setDraft(current => current ? current + '\n\n' + prompt + ' ' : prompt + ' ');
  const handleImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Please choose an image file.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      setImage({ data: raw.split(',')[1] || '', type: file.type, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50 via-white to-violet-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-violet-950/30 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm"><Sparkles className="w-5 h-5" /></div>
            <div><h2 className="text-lg font-bold text-slate-900 dark:text-white">DeskKit AI</h2><p className="text-xs text-slate-600 dark:text-slate-400">One workspace. Multiple AI models.</p></div>
          </div>
          <button onClick={() => setShowSettings(v => !v)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900 px-3 py-2 text-xs font-semibold hover:border-indigo-400"><Settings2 className="w-4 h-4" /> AI settings</button>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Model</span>
          <div className="relative">
            <button onClick={() => setShowModelList(v => !v)} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium max-w-[min(75vw,360px)]">
              <span className="truncate">{selectedModel?.name || (model === DEFAULT_MODEL ? 'OpenRouter Free Router (auto)' : model)}</span><ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>
            {showModelList && <div className="absolute z-20 top-full left-0 mt-1 w-72 max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1">
              <button onClick={() => { setModel(DEFAULT_MODEL); setShowModelList(false); }} className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-indigo-50 dark:hover:bg-slate-800"><b>Auto · Free router</b><p className="text-slate-500 mt-0.5">Chooses an available free model</p></button>
              {models.map(m => <button key={m.id} onClick={() => { setModel(m.id); setShowModelList(false); }} className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-indigo-50 dark:hover:bg-slate-800"><b>{m.name || m.id}</b><p className="text-slate-500 mt-0.5 truncate">{m.id}</p></button>)}
              {models.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">Free model list is unavailable. Auto router and manual model ID are still available.</p>}
            </div>}
          </div>
          <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[10px] font-semibold">Free models</span>
        </div>
      </section>

      {showSettings && <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between"><h3 className="font-semibold text-sm flex items-center gap-2"><KeyRound className="w-4 h-4" /> Your API key</h3><button onClick={() => setShowSettings(false)} aria-label="Close settings"><X className="w-4 h-4" /></button></div>
        <div className="flex gap-2"><input type={showKey ? 'text' : 'password'} value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-or-v1-..." className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500" /><button onClick={() => setShowKey(v => !v)} className="px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">{showKey ? 'Hide' : 'Show'}</button></div>
        <div className="flex flex-wrap items-center gap-3 text-xs"><a className="text-indigo-600 dark:text-indigo-400 underline" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">Get an OpenRouter key</a><button onClick={() => { setApiKey(''); localStorage.removeItem('deskkit-openrouter-key'); }} className="text-rose-600 hover:underline">Remove key</button><button onClick={() => { setModel(model.trim() || DEFAULT_MODEL); setShowSettings(false); }} className="ml-auto rounded-lg bg-indigo-600 text-white px-3 py-2 font-semibold">Save settings</button></div>
        <label className="block text-xs text-slate-500 dark:text-slate-400">Or enter a custom OpenRouter model ID<input value={model} onChange={e => setModel(e.target.value)} placeholder="provider/model:free" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500" /></label>
        <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">Your key is stored only in this browser's local storage and sent directly to OpenRouter from your device. Do not use a shared/public computer. Free-model availability and limits are controlled by OpenRouter and each provider.</p>
      </section>}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {messages.length === 0 ? <div className="p-6 sm:p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 flex items-center justify-center"><Bot className="w-7 h-7" /></div>
          <h3 className="mt-4 text-lg font-bold">What can I help you with?</h3><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Ask questions, write, translate, summarize, code, or analyze an image.</p>
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-2xl mx-auto">{STARTERS.map(([icon, label, prompt]) => <button key={label} onClick={() => chooseStarter(prompt)} className="text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-slate-800"><span className="text-lg">{icon}</span><span className="block mt-1 text-xs font-semibold">{label}</span></button>)}</div>
        </div> : <div className="p-4 sm:p-6 space-y-5 min-h-72 max-h-[58vh] overflow-y-auto">
          {messages.map((m, i) => <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'assistant' && <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0"><Bot className="w-4 h-4" /></div>}
            <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap break-words leading-relaxed ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-br-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-md'}`}>{m.content}</div>
          </div>)}
          {busy && <div className="flex gap-3 items-center text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Thinking…</div>}
          <div ref={bottomRef} />
        </div>}
        {error && <div className="mx-4 mb-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-3 py-2 text-xs">{error}</div>}
        {image && <div className="mx-4 mb-2 flex items-center gap-2 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 p-2"><ImagePlus className="w-4 h-4" /><span className="truncate flex-1">{image.name}</span><button onClick={() => setImage(null)}><X className="w-4 h-4" /></button></div>}
        <div className="border-t border-slate-200 dark:border-slate-800 p-3 sm:p-4">
          <div className="flex items-end gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 focus-within:border-indigo-500">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => handleImage(e.target.files?.[0])} />
            <button onClick={() => fileRef.current?.click()} title="Attach image" className="p-2 text-slate-500 hover:text-indigo-600"><ImagePlus className="w-5 h-5" /></button>
            <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Message DeskKit AI…" rows={2} className="flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-slate-400" />
            <button onClick={() => void send()} disabled={busy || (!draft.trim() && !image)} className="p-2.5 rounded-lg bg-indigo-600 text-white disabled:opacity-40 hover:bg-indigo-700"><Send className="w-4 h-4" /></button>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400"><span>Enter to send · Shift+Enter for new line</span><div className="flex gap-3"><button onClick={() => { setMessages([]); setError(''); setImage(null); }} className="hover:text-rose-500 flex items-center gap-1"><Trash2 className="w-3 h-3" /> Clear chat</button><span>AI can make mistakes</span></div></div>
        </div>
      </section>
    </div>
  );
}
