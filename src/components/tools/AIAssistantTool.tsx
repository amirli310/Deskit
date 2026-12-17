import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, Download, ImagePlus, KeyRound, Loader2, Plus, Search, Send, Settings2, Trash2, X } from 'lucide-react';

type ChatMessage = { role: 'user' | 'assistant'; content: string; imageData?: string; imageName?: string };
type Model = { id: string; name?: string; pricing?: { prompt?: string; completion?: string } };
type Conversation = { id: string; title: string; createdAt: number; updatedAt: number; model: string; messages: ChatMessage[] };
const API = 'https://openrouter.ai/api/v1';
const DB = 'deskkit-local-ai';
const STORE = 'conversations';
const DEFAULT_MODEL = 'openrouter/free';
const STARTERS = [['✍️','Write','Write a clear, engaging text about:'],['📝','Summarize','Summarize the following text into key points:'],['🌍','Translate','Translate the following text into Persian:'],['💡','Explain','Explain this in simple terms with examples:'],['💻','Code','Help me write or debug code for this request:'],['✨','Improve','Rewrite and improve this text while preserving its meaning:']];
let dbPromise: Promise<IDBDatabase> | undefined;
function openDB(): Promise<IDBDatabase> {
  if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
    const req = indexedDB.open(DB,1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE,{keyPath:'id'}); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function allChats(): Promise<Conversation[]> {
  const db = await openDB();
  return new Promise((resolve,reject) => { const r=db.transaction(STORE).objectStore(STORE).getAll(); r.onsuccess=()=>resolve((r.result as Conversation[]).sort((a,b)=>b.updatedAt-a.updatedAt)); r.onerror=()=>reject(r.error); });
}
async function putChat(chat: Conversation): Promise<void> {
  const db=await openDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(chat);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
}
async function deleteChat(id:string): Promise<void> {
  const db=await openDB();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
}
const makeId=()=>crypto.randomUUID?.() || String(Date.now());

export function AIAssistantTool() {
  const [apiKey,setApiKey]=useState(()=>localStorage.getItem('deskkit-openrouter-key')||'');
  const [model,setModel]=useState(()=>localStorage.getItem('deskkit-openrouter-model')||DEFAULT_MODEL);
  const [models,setModels]=useState<Model[]>([]);
  const [showSettings,setShowSettings]=useState(false);
  const [draft,setDraft]=useState('');
  const [messages,setMessages]=useState<ChatMessage[]>([]);
  const [chats,setChats]=useState<Conversation[]>([]);
  const [activeId,setActiveId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [image,setImage]=useState<{data:string;type:string;name:string}|null>(null);
  const [modelList,setModelList]=useState(false);
  const [showKey,setShowKey]=useState(false);
  const [query,setQuery]=useState('');
  const fileRef=useRef<HTMLInputElement>(null);
  const importRef=useRef<HTMLInputElement>(null);
  const bottomRef=useRef<HTMLDivElement>(null);
  const refresh=async()=>{try{setChats(await allChats());}catch(e){setError(e instanceof Error?e.message:'Could not load local chat history.');}};
  useEffect(()=>{void refresh();fetch(API+'/models').then(r=>r.ok?r.json():Promise.reject()).then(d=>setModels((d.data||[]).filter((m:Model)=>Number(m.pricing?.prompt||1)===0&&Number(m.pricing?.completion||1)===0).sort((a:Model,b:Model)=>(a.name||a.id).localeCompare(b.name||b.id)))).catch(()=>setModels([]));},[]);
  useEffect(()=>{localStorage.setItem('deskkit-openrouter-key',apiKey);},[apiKey]);
  useEffect(()=>{localStorage.setItem('deskkit-openrouter-model',model);},[model]);
  useEffect(()=>{bottomRef.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);
  const selectedModel=useMemo(()=>models.find(m=>m.id===model),[models,model]);
  const filtered=useMemo(()=>chats.filter(c=>c.title.toLowerCase().includes(query.toLowerCase())),[chats,query]);
  const newChat=()=>{if(busy)return;setActiveId(null);setMessages([]);setDraft('');setImage(null);setError('');};
  const openChat=(c:Conversation)=>{if(busy)return;setActiveId(c.id);setMessages(c.messages);setModel(c.model||DEFAULT_MODEL);setImage(null);setError('');};
  const removeChat=async(id:string)=>{if(!window.confirm('Delete this conversation from this device?'))return;try{await deleteChat(id);if(activeId===id)newChat();await refresh();}catch(e){setError(e instanceof Error?e.message:'Delete failed.');}};
  const exportChats=()=>{const blob=new Blob([JSON.stringify({version:1,conversations:chats},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='deskkit-ai-chats.json';a.click();URL.revokeObjectURL(url);};
  const importChats=async(file?:File)=>{if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.conversations))throw new Error('Invalid DeskKit backup.');for(const c of data.conversations)if(c?.id&&Array.isArray(c.messages))await putChat(c);await refresh();setError('');}catch(e){setError(e instanceof Error?e.message:'Import failed.');}finally{if(importRef.current)importRef.current.value='';}};
  const send=async(override?:string)=>{
    const text=(override??draft).trim();if((!text&&!image)||busy)return;
    if(!apiKey.trim()){setShowSettings(true);setError('Add your OpenRouter API key in AI settings first.');return;}
    const user:ChatMessage={role:'user',content:text||'Please analyze this image.',...(image?{imageData:`data:${image.type};base64,${image.data}`,imageName:image.name}:{})};
    const next=[...messages,user],now=Date.now(),id=activeId||makeId(),old=chats.find(c=>c.id===id);
    const chat:Conversation={id,title:old?.title||text.slice(0,56)||'Image conversation',createdAt:old?.createdAt||now,updatedAt:now,model,messages:next};
    setActiveId(id);setMessages(next);setDraft('');setError('');setBusy(true);
    try{
      await putChat(chat);await refresh();
      const userContent:any[]=[{type:'text',text:user.content}];if(image)userContent.push({type:'image_url',image_url:{url:user.imageData}});
      const response=await fetch(API+'/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${apiKey.trim()}`,'Content-Type':'application/json','HTTP-Referer':window.location.origin,'X-Title':'DeskKit AI'},body:JSON.stringify({model,messages:[...messages.map(m=>({role:m.role,content:m.content})),{role:'user',content:image?userContent:user.content}],temperature:0.7})});
      const data=await response.json();if(!response.ok)throw new Error(data?.error?.message||`Request failed (${response.status})`);
      const answer=data.choices?.[0]?.message?.content;if(!answer)throw new Error('The model returned an empty response.');
      const done={...chat,updatedAt:Date.now(),messages:[...next,{role:'assistant' as const,content:typeof answer==='string'?answer:JSON.stringify(answer)}]};
      await putChat(done);setMessages(done.messages);setImage(null);await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Request failed.');await putChat(chat).catch(()=>{});await refresh();}
    finally{setBusy(false);}
  };
  const handleImage=(file?:File)=>{if(!file)return;if(!file.type.startsWith('image/')){setError('Please choose an image file.');return;}const reader=new FileReader();reader.onload=()=>{const raw=String(reader.result||'');setImage({data:raw.split(',')[1]||'',type:file.type,name:file.name});};reader.readAsDataURL(file);};
  return <div className="space-y-5">
    <section className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-gradient-to-br from-indigo-50 via-white to-violet-50 dark:from-indigo-950/40 dark:via-slate-900 dark:to-violet-950/30 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-center gap-3"><div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center"><Bot className="w-5 h-5"/></div><div><h2 className="text-lg font-bold">DeskKit AI</h2><p className="text-xs text-slate-500">Chat history is saved on this device.</p></div></div><div className="flex gap-2"><button onClick={newChat} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><Plus className="w-4 h-4"/>New chat</button><button onClick={()=>setShowSettings(v=>!v)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"><Settings2 className="w-4 h-4"/>AI settings</button></div></div>
      <div className="mt-5 flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">Model</span><div className="relative"><button onClick={()=>setModelList(v=>!v)} className="flex items-center gap-2 rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 text-xs max-w-[min(75vw,360px)]"><span className="truncate">{selectedModel?.name||(model===DEFAULT_MODEL?'OpenRouter Free Router (auto)':model)}</span><ChevronDown className="w-3.5 h-3.5"/></button>{modelList&&<div className="absolute z-20 top-full left-0 mt-1 w-72 max-h-64 overflow-y-auto rounded-xl border bg-white dark:bg-slate-900 shadow-xl p-1"><button onClick={()=>{setModel(DEFAULT_MODEL);setModelList(false);}} className="w-full text-left px-3 py-2 text-xs"><b>Auto · Free router</b><p className="text-slate-500">Chooses an available free model</p></button>{models.map(m=><button key={m.id} onClick={()=>{setModel(m.id);setModelList(false);}} className="w-full text-left px-3 py-2 text-xs"><b>{m.name||m.id}</b><p className="text-slate-500 truncate">{m.id}</p></button>)}</div>}</div><span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-1 text-[10px]">Free models</span></div>
    </section>
    {showSettings&&<section className="rounded-xl border bg-white dark:bg-slate-900 p-4 space-y-3"><div className="flex justify-between"><h3 className="font-semibold text-sm flex gap-2"><KeyRound className="w-4 h-4"/>Your API key</h3><button onClick={()=>setShowSettings(false)}><X className="w-4 h-4"/></button></div><div className="flex gap-2"><input type={showKey?'text':'password'} value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="sk-or-v1-..." className="min-w-0 flex-1 rounded-lg border bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"/><button onClick={()=>setShowKey(v=>!v)} className="px-3 rounded-lg border text-xs">{showKey?'Hide':'Show'}</button></div><div className="flex flex-wrap gap-3 text-xs"><a className="text-indigo-600 underline" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">Get an OpenRouter key</a><button onClick={()=>{setApiKey('');localStorage.removeItem('deskkit-openrouter-key');}} className="text-rose-600">Remove key</button><button onClick={()=>setShowSettings(false)} className="ml-auto rounded-lg bg-indigo-600 text-white px-3 py-2">Save settings</button></div><label className="block text-xs text-slate-500">Custom OpenRouter model ID<input value={model} onChange={e=>setModel(e.target.value)} placeholder="provider/model:free" className="mt-1 w-full rounded-lg border bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"/></label><p className="text-[11px] text-amber-700 dark:text-amber-300">API key and model are stored in this browser. Chat text and images are sent to OpenRouter and the selected model provider for AI processing.</p></section>}
    <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-4">
      <aside className="rounded-2xl border bg-white dark:bg-slate-900 p-3 space-y-3"><div className="flex items-center justify-between"><h3 className="text-sm font-bold">Local history</h3><button onClick={exportChats} title="Export backup" className="p-2"><Download className="w-4 h-4"/></button></div><div className="relative"><Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search chats..." className="w-full rounded-lg border bg-slate-50 dark:bg-slate-950 pl-8 pr-2 py-2 text-xs"/></div><input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={e=>void importChats(e.target.files?.[0])}/><button onClick={()=>importRef.current?.click()} className="text-xs text-indigo-600">Import JSON backup</button><div className="space-y-1 max-h-[420px] overflow-y-auto">{filtered.map(c=><div key={c.id} className={`flex items-center rounded-lg ${activeId===c.id?'bg-indigo-50 dark:bg-indigo-950/50':'hover:bg-slate-50 dark:hover:bg-slate-800'}`}><button onClick={()=>openChat(c)} className="min-w-0 flex-1 text-left px-2 py-2"><span className="block truncate text-xs font-medium">{c.title}</span><span className="block text-[10px] text-slate-400">{new Date(c.updatedAt).toLocaleString()}</span></button><button onClick={()=>void removeChat(c.id)} title="Delete" className="p-2 text-slate-400 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5"/></button></div>)}{!filtered.length&&<p className="px-2 py-4 text-xs text-slate-400">No saved chats yet.</p>}</div><p className="text-[10px] text-slate-400">Stored in IndexedDB on this browser. Export a backup before clearing site data.</p></aside>
      <section className="rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden">
        {messages.length===0?<div className="p-6 sm:p-10 text-center"><div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center"><Bot className="w-7 h-7"/></div><h3 className="mt-4 text-lg font-bold">What can I help you with?</h3><p className="mt-1 text-sm text-slate-500">Ask questions, write, translate, summarize, code, or analyze an image.</p><div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-2xl mx-auto">{STARTERS.map(([icon,label,prompt])=><button key={label} onClick={()=>setDraft(prompt+' ')} className="text-left rounded-xl border p-3"><span className="text-lg">{icon}</span><span className="block mt-1 text-xs font-semibold">{label}</span></button>)}</div></div>:<div className="p-4 sm:p-6 space-y-5 min-h-72 max-h-[58vh] overflow-y-auto">{messages.map((m,i)=><div key={i} className={`flex gap-3 ${m.role==='user'?'justify-end':'justify-start'}`}>{m.role==='assistant'&&<div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0"><Bot className="w-4 h-4"/></div>}<div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap break-words leading-relaxed ${m.role==='user'?'bg-indigo-600 text-white':'bg-slate-100 dark:bg-slate-800'}`}>{m.imageData&&<img src={m.imageData} alt={m.imageName||'Attached image'} className="max-w-full max-h-56 rounded-lg mb-2"/>}{m.content}</div></div>)}{busy&&<div className="flex gap-3 items-center text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin"/>Thinking…</div>}<div ref={bottomRef}/></div>}
        {error&&<div className="mx-4 mb-3 rounded-lg bg-rose-50 text-rose-700 px-3 py-2 text-xs">{error}</div>}
        {image&&<div className="mx-4 mb-2 flex items-center gap-2 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 p-2"><ImagePlus className="w-4 h-4"/><span className="truncate flex-1">{image.name}</span><button onClick={()=>setImage(null)}><X className="w-4 h-4"/></button></div>}
        <div className="border-t p-3 sm:p-4"><div className="flex items-end gap-2 rounded-xl border bg-slate-50 dark:bg-slate-950 p-2"><input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e=>handleImage(e.target.files?.[0])}/><button onClick={()=>fileRef.current?.click()} title="Attach image" className="p-2 text-slate-500"><ImagePlus className="w-5 h-5"/></button><textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send();}}} placeholder="Message DeskKit AI…" rows={2} className="flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none"/><button onClick={()=>void send()} disabled={busy||(!draft.trim()&&!image)} className="p-2.5 rounded-lg bg-indigo-600 text-white disabled:opacity-40"><Send className="w-4 h-4"/></button></div><div className="mt-2 flex justify-between text-[10px] text-slate-400"><span>Enter to send · Shift+Enter for new line</span><span>AI can make mistakes</span></div></div>
      </section>
    </div>
  </div>;
}
