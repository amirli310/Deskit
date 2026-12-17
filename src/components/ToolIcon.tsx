import {
  Braces,
  Bot,
  Calculator,
  CalendarDays,
  CheckSquare,
  Film,
  CloudSun,
  Code2,
  FileSpreadsheet,
  FileText,
  Files,
  Globe,
  Image,
  KeyRound,
  Landmark,
  Layers,
  LayoutGrid,
  Palette,
  PenTool,
  Percent,
  QrCode,
  Regex,
  Ruler,
  ScanLine,
  Sliders,
  SlidersHorizontal,
  StickyNote,
  Table2,
  Timer,
  Video,
  PlaySquare,
  FileSearch,
} from 'lucide-react';
import type { ToolId } from '../types/tools';

interface ToolIconProps {
  id: ToolId;
  className?: string;
}

export function ToolIcon({ id, className = 'w-4 h-4' }: ToolIconProps) {
  switch (id) {
    case 'ai-assistant':
      return <Bot className={className} />;
    case 'overview':
      return <LayoutGrid className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'qr-code':
      return <QrCode className={className} />;
    case 'qr-reader':
      return <ScanLine className={className} />;
    case 'notes':
      return <StickyNote className={className} />;
    case 'cloud-tasks':
      return <CheckSquare className={className} />;
    case 'coder':
      return <Code2 className={className} />;
    case 'image-resizer':
      return <Image className={className} />;
    case 'pdf-builder':
      return <Files className={className} />;
    case 'timezone-date':
      return <Globe className={className} />;
    case 'loan-savings':
      return <Landmark className={className} />;
    case 'json-encoder':
      return <Braces className={className} />;
    case 'regex-tester':
      return <Regex className={className} />;
    case 'csv-viewer':
      return <Table2 className={className} />;
    case 'unit-converter':
      return <Ruler className={className} />;
    case 'password-generator':
      return <KeyRound className={className} />;
    case 'percentage-tip':
      return <Percent className={className} />;
    case 'color-contrast':
      return <Palette className={className} />;
    case 'text-studio':
      return <FileText className={className} />;
    case 'timer-stopwatch':
      return <Timer className={className} />;
    case 'image-editor':
      return <SlidersHorizontal className={className} />;
    case 'svg-converter':
      return <PenTool className={className} />;
    case 'gradient-shadow':
      return <Layers className={className} />;
    case 'weather':
      return <CloudSun className={className} />;
    case 'solar-date':
      return <CalendarDays className={className} />;
    case 'pro-image-editor':
      return <Sliders className={className} />;
    case 'pro-video-editor':
      return <Film className={className} />;
    case 'doc-scanner':
      return <ScanLine className={className} />;
    case 'media-player':
      return <PlaySquare className={className} />;
    case 'office-editor':
      return <FileSpreadsheet className={className} />;
  }
}
