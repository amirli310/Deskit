import { Download, Menu, Moon, Search, Star, Sun, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewGrid } from './components/OverviewGrid';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ToolIcon } from './components/ToolIcon';
import { AIAssistantTool } from './components/tools/AIAssistantTool';
import { CalculatorTool } from './components/tools/CalculatorTool';
import { CloudNotesTool } from './components/tools/CloudNotesTool';
import { CloudTasksTool } from './components/tools/CloudTasksTool';
import { CoderTool } from './components/tools/CoderTool';
import { ColorContrastTool } from './components/tools/ColorContrastTool';
import { CsvViewerTool } from './components/tools/CsvViewerTool';
import { GradientShadowTool } from './components/tools/GradientShadowTool';
import { ImageEditorTool } from './components/tools/ImageEditorTool';
import { ImageResizerTool } from './components/tools/ImageResizerTool';
import { JsonEncoderTool } from './components/tools/JsonEncoderTool';
import { LoanSavingsTool } from './components/tools/LoanSavingsTool';
import { PasswordGeneratorTool } from './components/tools/PasswordGeneratorTool';
import { PdfBuilderTool } from './components/tools/PdfBuilderTool';
import { PercentageTipTool } from './components/tools/PercentageTipTool';
import { QrCodeTool } from './components/tools/QrCodeTool';
import { QrReaderTool } from './components/tools/QrReaderTool';
import { RegexTesterTool } from './components/tools/RegexTesterTool';
import { SolarDateTool } from './components/tools/SolarDateTool';
import { SvgConverterTool } from './components/tools/SvgConverterTool';
import { TextStudioTool } from './components/tools/TextStudioTool';
import { TimerStopwatchTool } from './components/tools/TimerStopwatchTool';
import { TimezoneDateTool } from './components/tools/TimezoneDateTool';
import { UnitConverterTool } from './components/tools/UnitConverterTool';
import { WeatherTool } from './components/tools/WeatherTool';
import { ProVideoEditorTool } from './components/tools/VideoEditorTool';
import { DocumentScannerTool } from './components/tools/DocumentScannerTool';
import { MediaPlayerTool } from './components/tools/MediaPlayerTool';
import { OfficeEditorTool } from './components/tools/OfficeEditorTool';
import { useFavorites } from './hooks/useFavorites';
import { useTheme } from './hooks/useTheme';
import { TOOL_GROUPS, TOOLS, getGroupLabel, type ToolId } from './types/tools';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { favorites, toggleFavorite } = useFavorites();
  const [activeTool, setActiveTool] = useState<ToolId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const activeMeta = useMemo(
    () => TOOLS.find((t) => t.id === activeTool) ?? null,
    [activeTool]
  );

  const pinnedSidebarTools = useMemo(
    () => TOOLS.filter((t) => favorites.includes(t.id)),
    [favorites]
  );

  const filteredSidebarTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TOOLS;
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        getGroupLabel(t.group).toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSelectTool = (id: ToolId) => {
    setActiveTool(id);
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (activeTool !== 'overview' || paletteOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const matched = TOOLS.find((t) => t.shortcut === e.key);
      if (matched) {
        e.preventDefault();
        setActiveTool(matched.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, paletteOpen]);

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectTool('overview')}
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          DeskKit
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tools..."
            aria-label="Filter tools"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setPaletteOpen(true);
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
        >
          <span>Quick Switch</span>
          <span className="font-mono">Ctrl+K</span>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Tools navigation">
        <button
          type="button"
          onClick={() => handleSelectTool('overview')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
            activeTool === 'overview'
              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <ToolIcon id="overview" className="w-4 h-4 shrink-0" />
          <span className="truncate">All Tools</span>
        </button>

        {!searchQuery.trim() && pinnedSidebarTools.length > 0 && (
          <>
            <div className="pt-3 pb-1 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Pinned
            </div>
            {pinnedSidebarTools.map((tool) => {
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={`pin-${tool.id}`}
                  type="button"
                  onClick={() => handleSelectTool(tool.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ToolIcon id={tool.id} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tool.name}</span>
                  </span>
                </button>
              );
            })}
          </>
        )}

        {TOOL_GROUPS.map((group) => {
          const groupTools = filteredSidebarTools.filter((t) => t.group === group.id);
          if (groupTools.length === 0) return null;
          return (
            <div key={group.id} className="space-y-0.5">
              <div className="pt-3 pb-1 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              {groupTools.map((tool) => {
                const isActive = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => handleSelectTool(tool.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 dark:bg-indigo-500 text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <ToolIcon id={tool.id} className="w-4 h-4 shrink-0" />
                      <span className="truncate">{tool.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}

        {filteredSidebarTools.length === 0 && (
          <p className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400">
            No matching tools.
          </p>
        )}
      </nav>

      {typeof window !== 'undefined' && window.location.protocol !== 'file:' && (
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <a
            href="./deskkit.html"
            download="deskkit-offline.html"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download Offline HTML</span>
          </a>
        </div>
      )}
    </div>
  );

  const renderToolContent = () => {
    switch (activeTool) {
      case 'ai-assistant':
        return <AIAssistantTool />;
      case 'overview':
        return (
          <OverviewGrid
            onSelectTool={handleSelectTool}
            searchQuery={searchQuery}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
          />
        );
      case 'calculator':
        return <CalculatorTool />;
      case 'qr-code':
        return <QrCodeTool />;
      case 'qr-reader':
        return <QrReaderTool />;
      case 'notes':
        return <CloudNotesTool />;
      case 'cloud-tasks':
        return <CloudTasksTool />;
      case 'coder':
        return <CoderTool />;
      case 'image-resizer':
        return <ImageResizerTool />;
      case 'pdf-builder':
        return <PdfBuilderTool />;
      case 'timezone-date':
        return <TimezoneDateTool />;
      case 'loan-savings':
        return <LoanSavingsTool />;
      case 'json-encoder':
        return <JsonEncoderTool />;
      case 'regex-tester':
        return <RegexTesterTool />;
      case 'csv-viewer':
        return <CsvViewerTool />;
      case 'unit-converter':
        return <UnitConverterTool />;
      case 'password-generator':
        return <PasswordGeneratorTool />;
      case 'percentage-tip':
        return <PercentageTipTool />;
      case 'color-contrast':
        return <ColorContrastTool />;
      case 'text-studio':
        return <TextStudioTool />;
      case 'timer-stopwatch':
        return <TimerStopwatchTool />;
      case 'image-editor':
        return <ImageEditorTool />;
      case 'svg-converter':
        return <SvgConverterTool />;
      case 'gradient-shadow':
        return <GradientShadowTool />;
      case 'weather':
        return <WeatherTool />;
      case 'solar-date':
        return <SolarDateTool />;
      case 'pro-image-editor':
        return <ImageEditorTool />;
      case 'pro-video-editor':
        return <ProVideoEditorTool />;
      case 'doc-scanner':
        return <DocumentScannerTool />;
      case 'media-player':
        return <MediaPlayerTool />;
      case 'office-editor':
        return <OfficeEditorTool />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full z-10">
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => handleSelectTool('overview')}
                className="font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 lg:hidden cursor-pointer"
              >
                DeskKit
              </button>
              <span className="text-slate-300 dark:text-slate-700 lg:hidden">/</span>
              <button
                type="button"
                onClick={() => handleSelectTool('overview')}
                className="hidden lg:inline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tools
              </button>
              {activeMeta && (
                <>
                  <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
                  <span className="hidden lg:inline text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    {getGroupLabel(activeMeta.group)}
                  </span>
                </>
              )}
              <span className="hidden lg:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeMeta ? activeMeta.name : 'All Tools'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {activeMeta && (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{getGroupLabel(activeMeta.group)}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                  {activeMeta.name}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {activeMeta.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => toggleFavorite(activeMeta.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    favorites.includes(activeMeta.id)
                      ? 'text-amber-500 fill-current'
                      : 'text-slate-400'
                  }`}
                />
                <span>{favorites.includes(activeMeta.id) ? 'Pinned' : 'Pin Tool'}</span>
              </button>
            </div>
          )}

          {renderToolContent()}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectTool={handleSelectTool}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <OfflineIndicator />
    </div>
  );
}
