import { ArrowRight, Star } from 'lucide-react';
import { useState } from 'react';
import {
  TOOL_GROUPS,
  TOOLS,
  getGroupLabel,
  type ToolGroup,
  type ToolId,
  type ToolMeta,
} from '../types/tools';
import { ToolIcon } from './ToolIcon';

interface OverviewGridProps {
  onSelectTool: (id: ToolId) => void;
  searchQuery: string;
  favorites: Exclude<ToolId, 'overview'>[];
  onToggleFavorite: (id: Exclude<ToolId, 'overview'>) => void;
}

export function OverviewGrid({
  onSelectTool,
  searchQuery,
  favorites,
  onToggleFavorite,
}: OverviewGridProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | ToolGroup>('all');

  const normalized = searchQuery.trim().toLowerCase();
  const filteredTools = TOOLS.filter((tool) => {
    const matchesGroup = groupFilter === 'all' || tool.group === groupFilter;
    if (!matchesGroup) return false;
    if (!normalized) return true;
    return (
      tool.name.toLowerCase().includes(normalized) ||
      tool.description.toLowerCase().includes(normalized) ||
      getGroupLabel(tool.group).toLowerCase().includes(normalized)
    );
  });

  const pinnedTools = filteredTools.filter((t) => favorites.includes(t.id));

  const renderCard = (tool: ToolMeta) => {
    const isFav = favorites.includes(tool.id);
    return (
      <div
        key={tool.id}
        className="group relative rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-5 hover:border-indigo-500/60 dark:hover:border-indigo-400/60 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
      >
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSelectTool(tool.id)}
              className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 group-hover:bg-indigo-600 group-hover:text-white dark:group-hover:bg-indigo-500 flex items-center justify-center transition-colors cursor-pointer"
              aria-label={`Open ${tool.name}`}
            >
              <ToolIcon id={tool.id} className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              {tool.shortcut && (
                <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  {tool.shortcut}
                </span>
              )}
              <button
                type="button"
                onClick={() => onToggleFavorite(tool.id)}
                aria-label={isFav ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isFav
                    ? 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                    : 'text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400'
                }`}
              >
                <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTool(tool.id)}
            className="text-left w-full space-y-1 cursor-pointer focus-visible:outline-none"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {getGroupLabel(tool.group)}
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {tool.name}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {tool.description}
            </p>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectTool(tool.id)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer w-fit"
        >
          <span>Open tool</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Everyday tools, organized by workflow
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Sorted into AI, Programming, Designing, and Utilities. Press 0–9 or Ctrl/Cmd+K to jump anywhere.
          </p>
        </div>

        {/* Group Filter */}
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 self-start shrink-0">
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              groupFilter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All ({TOOLS.length})
          </button>
          {TOOL_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupFilter(g.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                groupFilter === g.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {filteredTools.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No tools match &ldquo;{searchQuery}&rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try searching for coder, regex, csv, qr, pdf, notes, or calculator.
          </p>
        </div>
      ) : (
        <div className="space-y-9">
          {!normalized && groupFilter === 'all' && pinnedTools.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Pinned Tools
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {pinnedTools.map(renderCard)}
              </div>
            </section>
          )}

          {TOOL_GROUPS.map((group) => {
            const groupTools = filteredTools.filter((t) => t.group === group.id);
            if (groupTools.length === 0) return null;
            return (
              <section key={group.id} className="space-y-3">
                <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {group.label}
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {groupTools.length} tools
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {groupTools.map(renderCard)}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
