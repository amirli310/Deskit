export type ToolId =
  | 'overview'
  | 'ai-assistant'
  | 'calculator'
  | 'qr-code'
  | 'qr-reader'
  | 'notes'
  | 'cloud-tasks'
  | 'coder'
  | 'unit-converter'
  | 'password-generator'
  | 'percentage-tip'
  | 'color-contrast'
  | 'text-studio'
  | 'timer-stopwatch'
  | 'image-resizer'
  | 'pdf-builder'
  | 'timezone-date'
  | 'loan-savings'
  | 'json-encoder'
  | 'regex-tester'
  | 'csv-viewer'
  | 'image-editor'
  | 'svg-converter'
  | 'gradient-shadow'
  | 'weather'
  | 'solar-date'
  | 'pro-image-editor'
  | 'pro-video-editor'
  | 'doc-scanner'
  | 'media-player'
  | 'office-editor';

export type ToolGroup = 'ai' | 'programming' | 'designing' | 'utilities';

export const TOOL_GROUPS: { id: ToolGroup; label: string }[] = [
  { id: 'ai', label: 'Artificial Intelligence' },
  { id: 'programming', label: 'Programming' },
  { id: 'designing', label: 'Designing' },
  { id: 'utilities', label: 'Utilities' },
];

export interface ToolMeta {
  id: Exclude<ToolId, 'overview'>;
  name: string;
  group: ToolGroup;
  description: string;
  shortcut?: string;
}

export const TOOLS: ToolMeta[] = [
  {
    id: 'ai-assistant',
    name: 'AI Assistant',
    group: 'ai',
    description: 'Chat with all free and paid OpenRouter models, analyze images, and save every conversation locally using your own API key.',
    shortcut: '0',
  },
  // Programming
  {
    id: 'coder',
    name: 'Coder Editor',
    group: 'programming',
    description: 'Multi-tab code editor with syntax highlighting, AI inline editing for selected code, diff preview, and local save.',
    shortcut: '1',
  },
  {
    id: 'json-encoder',
    name: 'JSON & Encoder',
    group: 'programming',
    description: 'Format, minify, and validate JSON payloads or encode and decode Base64 and URLs.',
    shortcut: '2',
  },
  {
    id: 'regex-tester',
    name: 'Regex Tester',
    group: 'programming',
    description: 'Test regular expressions live with highlighted matches, capture groups, and replacement preview.',
    shortcut: '3',
  },
  {
    id: 'csv-viewer',
    name: 'CSV Viewer',
    group: 'programming',
    description: 'Browse, sort, filter, and edit CSV/TSV tables inline or export them to CSV and JSON.',
    shortcut: '4',
  },

  // Designing
  {
    id: 'color-contrast',
    name: 'Color & Contrast',
    group: 'designing',
    description: 'Convert HEX, RGB, and HSL values and check WCAG AA/AAA text contrast accessibility.',
    shortcut: '5',
  },
  {
    id: 'image-resizer',
    name: 'Image Resizer & Compressor',
    group: 'designing',
    description: 'Resize, compress to a target KB file size, compare before/after, and convert PNG, JPG, and WebP locally.',
    shortcut: '6',
  },
  {
    id: 'qr-code',
    name: 'QR Code Generator',
    group: 'designing',
    description: 'Create custom QR codes for links, text, Wi-Fi networks, or email with PNG and SVG export.',
    shortcut: '7',
  },
  {
    id: 'qr-reader',
    name: 'QR Code Reader',
    group: 'designing',
    description: 'Decode QR codes from uploaded screenshots, clipboard images, or your device camera.',
    shortcut: '8',
  },
  {
    id: 'pdf-builder',
    name: 'Images to PDF',
    group: 'designing',
    description: 'Combine multiple PNG, JPG, or WebP photos into a multi-page printable PDF locally.',
    shortcut: '9',
  },
  {
    id: 'image-editor',
    name: 'Image Editor',
    group: 'designing',
    description: 'Crop, rotate, flip, adjust brightness/contrast/filters, and export edited images.',
  },
  {
    id: 'svg-converter',
    name: 'SVG Previewer & Converter',
    group: 'designing',
    description: 'Preview SVG code safely, recolor strokes and fills, and export PNG, SVG, or Data URIs.',
  },
  {
    id: 'gradient-shadow',
    name: 'Gradient & Shadow Studio',
    group: 'designing',
    description: 'Craft CSS linear/radial gradients and multi-layered box shadows with instant CSS copy.',
  },
  {
    id: 'pro-image-editor',
    name: 'Pro Image Editor',
    group: 'designing',
    description: 'Advanced image editor with color adjustments, professional filters, sharpen, vignette, and transformation tools.',
  },
  {
    id: 'pro-video-editor',
    name: 'Pro Video Editor',
    group: 'designing',
    description: 'Adjust video color grading, playback speed, trim ranges, and add text overlays.',
  },
  {
    id: 'doc-scanner',
    name: 'Document Scanner',
    group: 'designing',
    description: 'Scan documents using your live camera or photos with magic color, black & white thresholding, and OCR.',
  },

  // Utilities
  {
    id: 'calculator',
    name: 'Calculator',
    group: 'utilities',
    description: 'Standard and scientific calculator with memory keys, keyboard input, and calculation history.',
  },
  {
    id: 'notes',
    name: 'Local Notes',
    group: 'utilities',
    description: 'Write and organize private notes saved locally in your browser with Markdown preview.',
  },
  {
    id: 'cloud-tasks',
    name: 'Local Checklist',
    group: 'utilities',
    description: 'Manage a private to-do checklist saved locally in your browser with priority filtering.',
  },
  {
    id: 'unit-converter',
    name: 'Unit Converter',
    group: 'utilities',
    description: 'Convert length, weight, temperature, volume, area, speed, and digital storage simultaneously.',
  },
  {
    id: 'password-generator',
    name: 'Password Generator',
    group: 'utilities',
    description: 'Generate strong random passwords or memorable passphrases with real entropy calculation.',
  },
  {
    id: 'percentage-tip',
    name: 'Percentage & Tip',
    group: 'utilities',
    description: 'Calculate percentages, percentage changes, sale discounts, and split restaurant bills fairly.',
  },
  {
    id: 'timezone-date',
    name: 'Time Zone & Dates',
    group: 'utilities',
    description: 'Compare meeting times across world cities and calculate differences or offsets between dates.',
  },
  {
    id: 'solar-date',
    name: 'Solar & Gregorian Date',
    group: 'utilities',
    description: 'Convert dates bidirectionally between Solar Hijri (Shamsi / Jalali) and Gregorian calendars.',
  },
  {
    id: 'loan-savings',
    name: 'Loan & Savings',
    group: 'utilities',
    description: 'Estimate monthly loan payments and project compound savings growth over time.',
  },
  {
    id: 'text-studio',
    name: 'Text Studio',
    group: 'utilities',
    description: 'Count words, characters, and reading time, and transform casing or clean up messy text.',
  },
  {
    id: 'timer-stopwatch',
    name: 'Timer & Stopwatch',
    group: 'utilities',
    description: 'Run a countdown timer with quick presets or track split laps with millisecond precision.',
  },
  {
    id: 'weather',
    name: 'Weather',
    group: 'utilities',
    description: 'Check live temperature, hourly conditions, and 7-day forecasts for any city or location.',
  },
  {
    id: 'media-player',
    name: 'Media Player',
    group: 'utilities',
    description: 'Universal media player for playing videos, music playlists, and viewing image slideshows.',
  },
  {
    id: 'office-editor',
    name: 'Office Files Editor',
    group: 'utilities',
    description: 'View, edit, create, and export spreadsheets (.xlsx, .csv, .ods) and documents (.docx, .doc, .txt, .pdf) locally.',
  },
];

export function getGroupLabel(group: ToolGroup): string {
  return TOOL_GROUPS.find((g) => g.id === group)?.label ?? group;
}
