import { Check, ChevronDown, RefreshCw, Search, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_OPENROUTER_MODEL,
  LS_OPENROUTER_FAV_MODELS,
  formatContextLength,
  formatModelPrice,
  isFreeModel,
  isVisionModel,
  type OpenRouterModel,
} from '../lib/openrouter';

type ModelFilterTab = 'all' | 'free' | 'vision' | 'pinned';

interface OpenRouterModelPickerProps {
  models: OpenRouterModel[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  onRefreshCatalog?: () => void;
  refreshing?: boolean;
  defaultFilter?: ModelFilterTab;
  compact?: boolean;
}

export function OpenRouterModelPicker({
  models,
  selectedModelId,
  onSelectModel,
  onRefreshCatalog,
  refreshing = false,
  defaultFilter = 'all',
  compact = false,
}: OpenRouterModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<ModelFilterTab>(defaultFilter);
  const [customId, setCustomId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LS_OPENROUTER_FAV_MODELS);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LS_OPENROUTER_FAV_MODELS, JSON.stringify(pinnedIds));
    } catch {
      // ignore
    }
  }, [pinnedIds]);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 20);

    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) ?? null,
    [models, selectedModelId]
  );

  const togglePin = (id: string) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const counts = useMemo(() => {
    let free = 0;
    let vision = 0;
    let pinned = 0;
    for (const m of models) {
      if (isFreeModel(m)) free++;
      if (isVisionModel(m)) vision++;
      if (pinnedIds.includes(m.id)) pinned++;
    }
    return { all: models.length, free, vision, pinned };
  }, [models, pinnedIds]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = models.filter((m) => {
      if (tab === 'free' && !isFreeModel(m)) return false;
      if (tab === 'vision' && !isVisionModel(m)) return false;
      if (tab === 'pinned' && !pinnedIds.includes(m.id)) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        (m.name ?? '').toLowerCase().includes(q)
      );
    });

    // Bring pinned models up when browsing 'all' without search
    if (tab === 'all' && !q && pinnedIds.length > 0) {
      return [...list].sort((a, b) => {
        if (a.id === DEFAULT_OPENROUTER_MODEL) return -1;
        if (b.id === DEFAULT_OPENROUTER_MODEL) return 1;
        const aPin = pinnedIds.includes(a.id);
        const bPin = pinnedIds.includes(b.id);
        if (aPin !== bPin) return aPin ? -1 : 1;
        return 0;
      });
    }
    return list;
  }, [models, search, tab, pinnedIds]);

  const applyCustomModel = () => {
    const trimmed = customId.trim();
    if (!trimmed) return;
    onSelectModel(trimmed);
    setCustomId('');
    setOpen(false);
  };

  const displayName =
    activeModel?.name ||
    (selectedModelId === DEFAULT_OPENROUTER_MODEL
      ? 'OpenRouter Free Router (Auto)'
      : selectedModelId);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-left text-xs text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 w-full' : 'px-3 py-2 max-w-[min(80vw,360px)]'
        }`}
      >
        <span className="truncate font-medium">{displayName}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:left-0 top-20 sm:top-full sm:mt-1.5 z-40 sm:w-[440px] max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col">
          {/* Search + Refresh Header */}
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${models.length} OpenRouter models...`}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {onRefreshCatalog && (
                <button
                  type="button"
                  onClick={onRefreshCatalog}
                  disabled={refreshing}
                  title="Refresh model catalog from OpenRouter"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close model picker"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Functional Filter Segmented Control */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'free', label: `Free (${counts.free})` },
                  { id: 'vision', label: `Vision (${counts.vision})` },
                  { id: 'pinned', label: `Pinned (${counts.pinned})` },
                ] as { id: ModelFilterTab; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex-1 px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap tabular-nums cursor-pointer ${
                    tab === item.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Model List */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {filteredModels.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No OpenRouter models match your filter.
              </div>
            ) : (
              filteredModels.map((m) => {
                const isSelected = m.id === selectedModelId;
                const isPinned = pinnedIds.includes(m.id);
                const free = isFreeModel(m);
                const vision = isVisionModel(m);
                const ctx = formatContextLength(m.context_length);
                const price = formatModelPrice(m);

                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2 px-3 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/80 dark:bg-indigo-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => togglePin(m.id)}
                      aria-label={isPinned ? `Unpin ${m.id}` : `Pin ${m.id}`}
                      className={`mt-0.5 p-1 rounded cursor-pointer shrink-0 ${
                        isPinned
                          ? 'text-amber-500 dark:text-amber-400'
                          : 'text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectModel(m.id);
                        setOpen(false);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {m.name || m.id}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {m.id}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span className={free ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                          {price}
                        </span>
                        {ctx && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{ctx}</span>
                          </>
                        )}
                        {vision && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Vision</span>
                          </>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Custom Model ID Footer */}
          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
            <input
              type="text"
              value={customId}
              onChange={(e) => setCustomId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyCustomModel();
                }
              }}
              placeholder="Custom slug e.g. openai/gpt-4o-mini"
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={applyCustomModel}
              disabled={!customId.trim()}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              Use ID
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
