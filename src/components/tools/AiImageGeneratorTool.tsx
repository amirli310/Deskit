import { Download, Sparkles, Wand2, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useState } from 'react';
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

const PROMPT_PRESETS = [
  'Studio product photography of a luxury minimalist ceramic coffee mug on travertine stone, soft side lighting, 8k',
  'Cinematic wide-angle view of a futuristic eco-city with vertical gardens and solar towers at golden hour',
  'High-contrast documentary editorial photo of an artisan woodworker in a sunlit workshop, Leica 35mm style',
  'Clean scientific isometric 3D rendering of a quantum computer processor core with glowing neon traces',
  'Hand-crafted fantasy game card illustration of a glowing celestial crystal staff, vibrant colors',
];

export function AiImageGeneratorTool() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(LS_OPENROUTER_KEY) || '');
  const [model, setModel] = useState(
    () => localStorage.getItem(LS_OPENROUTER_MODEL) || DEFAULT_OPENROUTER_MODEL
  );
  const [models, setModels] = useState<OpenRouterModel[]>(() => readCachedModels());
  const [refreshingModels, setRefreshingModels] = useState(false);

  const [prompt, setPrompt] = useState(PROMPT_PRESETS[0]);
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '4:3' | '9:16'>('1:1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);

  const handleRefreshModels = async () => {
    setRefreshingModels(true);
    try {
      setModels(await fetchAllOpenRouterModels(true));
    } catch {
      // keep cache
    } finally {
      setRefreshingModels(false);
    }
  };

  const handleGenerate = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    if (!apiKey.trim()) {
      setError('Add your OpenRouter API key first to generate AI image prompts or concepts.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const response = await streamOpenRouterChat({
        apiKey,
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are an expert AI art director and prompt engineer. When the user requests an image concept, write a professional, highly detailed expanded prompt, lighting specs, and describe the visual composition in rich detail inside markdown, plus output an SVG placeholder or CSS visual representation when applicable.',
          },
          {
            role: 'user',
            content: `Create an image concept and detailed prompt for: ${text} (Aspect Ratio: ${aspectRatio})`,
          },
        ],
        onToken: () => {},
      });

      setGeneratedHtml(response);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                AI Image & Concept Generator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generate professional art direction prompts, composition guides, and visual concepts using any OpenRouter model.
              </p>
            </div>
          </div>

          <OpenRouterModelPicker
            models={models}
            selectedModelId={model}
            onSelectModel={setModel}
            onRefreshCatalog={() => void handleRefreshModels()}
            refreshing={refreshingModels}
          />
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
            <span>Inspiration Presets</span>
            <span>Aspect Ratio: {aspectRatio}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(preset)}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer truncate max-w-xs"
              >
                Preset {idx + 1}
              </button>
            ))}
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Describe the image, art style, lighting, and subject..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
              {(['1:1', '16:9', '4:3', '9:16'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded-md cursor-pointer ${
                    aspectRatio === ratio
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={busy || !prompt.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              <span>{busy ? 'Generating Concept...' : 'Generate Art Direction'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg bg-rose-50 text-rose-700 px-3 py-2 text-xs">
            {error}
          </div>
        )}

        {generatedHtml && (
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Generated Art Concept & Prompts
              </span>
              <CopyButton text={generatedHtml} label="Copy Prompt Guide" variant="subtle" />
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 max-h-96 overflow-y-auto">
              <MarkdownMessage content={generatedHtml} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
