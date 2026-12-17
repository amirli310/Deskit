import { jsPDF } from 'jspdf';
import mammoth from 'mammoth';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Columns,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Plus,
  Quote,
  Redo2,
  RemoveFormatting,
  Rows,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import * as XLSX from 'xlsx';

type OfficeMode = 'empty' | 'sheet' | 'doc';

interface SheetData {
  name: string;
  rows: string[][];
}

const DEFAULT_SHEET_ROWS = 14;
const DEFAULT_SHEET_COLS = 8;

const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'span',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'img',
]);

function sanitizeHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'form', 'input'].includes(tag)) {
      return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const cleanEl = document.createElement(tag);

    if (tag === 'a') {
      const href = (el.getAttribute('href') ?? '').trim();
      if (/^(https?:|mailto:|#)/i.test(href)) {
        cleanEl.setAttribute('href', href);
        cleanEl.setAttribute('rel', 'noopener noreferrer');
        cleanEl.setAttribute('target', '_blank');
      }
    } else if (tag === 'img') {
      const src = (el.getAttribute('src') ?? '').trim();
      if (/^(https?:|data:image\/(png|jpeg|jpg|gif|webp);base64,)/i.test(src)) {
        cleanEl.setAttribute('src', src);
      } else {
        return null;
      }
      const alt = el.getAttribute('alt');
      if (alt) cleanEl.setAttribute('alt', alt);
    } else if (tag === 'td' || tag === 'th') {
      const colspan = el.getAttribute('colspan');
      const rowspan = el.getAttribute('rowspan');
      if (colspan && /^\d+$/.test(colspan)) cleanEl.setAttribute('colspan', colspan);
      if (rowspan && /^\d+$/.test(rowspan)) cleanEl.setAttribute('rowspan', rowspan);
    }

    el.childNodes.forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) cleanEl.appendChild(cleaned);
    });

    return cleanEl;
  };

  const container = document.createElement('div');
  doc.body.childNodes.forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });

  return container.innerHTML || '<p></p>';
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colIndexToLetter(index: number): string {
  let n = index;
  let res = '';
  while (n >= 0) {
    res = String.fromCharCode((n % 26) + 65) + res;
    n = Math.floor(n / 26) - 1;
  }
  return res;
}

function cellRefToCoords(ref: string): { row: number; col: number } | null {
  const match = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  const colStr = match[1];
  const rowNum = parseInt(match[2], 10);
  if (rowNum < 1) return null;
  let col = 0;
  for (let i = 0; i < colStr.length; i++) {
    col = col * 26 + (colStr.charCodeAt(i) - 64);
  }
  return { row: rowNum - 1, col: col - 1 };
}

function createEmptyGrid(rowsCount = DEFAULT_SHEET_ROWS, colsCount = DEFAULT_SHEET_COLS): string[][] {
  return Array.from({ length: rowsCount }, () => Array.from({ length: colsCount }, () => ''));
}

function normalizeGrid(rawRows: unknown[][]): string[][] {
  const maxCols = Math.max(
    DEFAULT_SHEET_COLS,
    ...rawRows.map((r) => (Array.isArray(r) ? r.length : 0))
  );
  const targetRows = Math.max(DEFAULT_SHEET_ROWS, rawRows.length);
  const out: string[][] = [];
  for (let r = 0; r < targetRows; r++) {
    const srcRow = Array.isArray(rawRows[r]) ? rawRows[r] : [];
    const row: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const cell = srcRow[c];
      row.push(cell === null || cell === undefined ? '' : String(cell));
    }
    out.push(row);
  }
  return out;
}

function evaluateArithmetic(expr: string): number | null {
  const tokens = expr.replace(/\s+/g, '').match(/(\d+(?:\.\d+)?|\+|\-|\*|\/|\(|\))/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) return null;
  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const rhs = parseFactor();
      val = op === '*' ? val * rhs : rhs === 0 ? NaN : val / rhs;
    }
    return val;
  };

  const parseFactor = (): number => {
    if (tokens[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (tokens[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (tokens[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (tokens[pos] === ')') pos++;
      return val;
    }
    const num = Number(tokens[pos++]);
    return num;
  };

  try {
    const result = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

function evaluateSheetCell(
  rows: string[][],
  r: number,
  c: number,
  visited: Set<string> = new Set()
): string {
  const raw = rows[r]?.[c] ?? '';
  if (!raw.startsWith('=')) return raw;

  const key = `${r}:${c}`;
  if (visited.has(key)) return '#REF!';
  const nextVisited = new Set(visited);
  nextVisited.add(key);

  const formula = raw.slice(1).trim();
  const fnMatch = formula.match(/^(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\(([^)]+)\)$/i);
  if (fnMatch) {
    const fnName = fnMatch[1].toUpperCase();
    const arg = fnMatch[2].trim();
    const nums: number[] = [];

    for (const part of arg.split(',')) {
      const rangeParts = part.trim().split(':');
      if (rangeParts.length === 2) {
        const start = cellRefToCoords(rangeParts[0]);
        const end = cellRefToCoords(rangeParts[1]);
        if (start && end) {
          const rMin = Math.min(start.row, end.row);
          const rMax = Math.max(start.row, end.row);
          const cMin = Math.min(start.col, end.col);
          const cMax = Math.max(start.col, end.col);
          for (let ri = rMin; ri <= rMax; ri++) {
            for (let ci = cMin; ci <= cMax; ci++) {
              const v = evaluateSheetCell(rows, ri, ci, nextVisited);
              if (v !== '' && !Number.isNaN(Number(v))) {
                nums.push(Number(v));
              }
            }
          }
        }
      } else {
        const coord = cellRefToCoords(part);
        if (coord) {
          const v = evaluateSheetCell(rows, coord.row, coord.col, nextVisited);
          if (v !== '' && !Number.isNaN(Number(v))) nums.push(Number(v));
        } else if (!Number.isNaN(Number(part))) {
          nums.push(Number(part));
        }
      }
    }

    if (fnName === 'COUNT') return String(nums.length);
    if (nums.length === 0) return '0';
    if (fnName === 'SUM') return String(Number(nums.reduce((a, b) => a + b, 0).toFixed(6)));
    if (fnName === 'AVG' || fnName === 'AVERAGE') {
      return String(Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(6)));
    }
    if (fnName === 'MIN') return String(Math.min(...nums));
    if (fnName === 'MAX') return String(Math.max(...nums));
  }

  // Replace cell references inside simple arithmetic expression
  const expanded = formula.replace(/\b([A-Z]{1,3}\d{1,4})\b/gi, (token) => {
    const coord = cellRefToCoords(token);
    if (!coord) return token;
    const val = evaluateSheetCell(rows, coord.row, coord.col, nextVisited);
    if (val === '') return '0';
    return Number.isNaN(Number(val)) ? 'NaN' : val;
  });

  const computed = evaluateArithmetic(expanded);
  return computed !== null ? String(Number(computed.toFixed(6))) : '#ERR';
}

export function OfficeEditorTool() {
  const [mode, setMode] = useState<OfficeMode>('empty');
  const [fileName, setFileName] = useState<string>('untitled');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Spreadsheet state
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);
  const [editingSheetName, setEditingSheetName] = useState<boolean>(false);
  const [sheetNameDraft, setSheetNameDraft] = useState<string>('');

  // Document state
  const [docHtml, setDocHtml] = useState<string>('<p></p>');
  const [docStats, setDocStats] = useState<{ words: number; chars: number; paragraphs: number }>({
    words: 0,
    chars: 0,
    paragraphs: 0,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const activeSheet = sheets[activeSheetIdx] ?? null;

  const updateDocStats = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const text = el.innerText || '';
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = text.replace(/\n/g, '').length;
    const paragraphs = trimmed ? trimmed.split(/\n+/).filter((line) => line.trim().length > 0).length : 0;
    setDocStats({ words, chars, paragraphs });
  }, []);

  useEffect(() => {
    if (mode === 'doc' && editorRef.current) {
      if (editorRef.current.innerHTML !== docHtml) {
        editorRef.current.innerHTML = docHtml;
      }
      updateDocStats(editorRef.current);
    }
  }, [mode, docHtml, updateDocStats]);

  const createNewSpreadsheet = () => {
    setErrorMsg('');
    setFileName('spreadsheet');
    setSheets([{ name: 'Sheet1', rows: createEmptyGrid() }]);
    setActiveSheetIdx(0);
    setSelectedCell({ row: 0, col: 0 });
    setEditingCellKey(null);
    setMode('sheet');
  };

  const createNewDocument = () => {
    setErrorMsg('');
    setFileName('document');
    setDocHtml('<h1>Untitled Document</h1><p>Start typing or paste your content here...</p>');
    setMode('doc');
  };

  const handleOpenFile = async (file: File) => {
    setErrorMsg('');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'untitled';

    try {
      if (['xlsx', 'xls', 'csv', 'tsv', 'ods'].includes(ext)) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const loadedSheets: SheetData[] = workbook.SheetNames.map((name) => {
          const ws = workbook.Sheets[name];
          const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
            header: 1,
            raw: false,
            defval: '',
          });
          return {
            name,
            rows: normalizeGrid(rawRows),
          };
        });

        if (loadedSheets.length === 0) {
          loadedSheets.push({ name: 'Sheet1', rows: createEmptyGrid() });
        }

        setFileName(baseName);
        setSheets(loadedSheets);
        setActiveSheetIdx(0);
        setSelectedCell({ row: 0, col: 0 });
        setEditingCellKey(null);
        setMode('sheet');
        return;
      }

      if (ext === 'docx') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        const safe = sanitizeHtml(result.value || '<p></p>');
        setFileName(baseName);
        setDocHtml(safe);
        setMode('doc');
        return;
      }

      if (ext === 'doc') {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        // Check if saved as zip (.docx renamed to .doc)
        if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
          const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
          const safe = sanitizeHtml(result.value || '<p></p>');
          setFileName(baseName);
          setDocHtml(safe);
          setMode('doc');
          return;
        }
        // Check if saved as HTML-backed .doc
        const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        if (/<html|<body|<p/i.test(decoded)) {
          setFileName(baseName);
          setDocHtml(sanitizeHtml(decoded));
          setMode('doc');
          return;
        }
        setErrorMsg(
          'Legacy binary Word 97-2003 (.doc) files are not supported natively. Convert to .docx or open HTML/Word-HTML .doc files.'
        );
        return;
      }

      if (['html', 'htm'].includes(ext)) {
        const text = await file.text();
        setFileName(baseName);
        setDocHtml(sanitizeHtml(text));
        setMode('doc');
        return;
      }

      if (['txt', 'md', 'rtf'].includes(ext)) {
        const text = await file.text();
        const paragraphs = text
          .split(/\r?\n/)
          .map((line) => `<p>${line ? escapeHtmlText(line) : '<br>'}</p>`)
          .join('');
        setFileName(baseName);
        setDocHtml(paragraphs || '<p></p>');
        setMode('doc');
        return;
      }

      setErrorMsg(
        `Unsupported file format ".${ext}". Supported files: .xlsx, .xls, .csv, .ods, .docx, .html, .txt, .md.`
      );
    } catch (err) {
      console.error('Failed to open office file:', err);
      setErrorMsg('Could not read the selected file. Please verify it is not corrupted or password-protected.');
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleOpenFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleOpenFile(file);
  };

  // Spreadsheet actions
  const updateCell = (row: number, col: number, value: string) => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        const nextRows = sheet.rows.map((r, rIdx) =>
          rIdx === row ? r.map((c, cIdx) => (cIdx === col ? value : c)) : r
        );
        return { ...sheet, rows: nextRows };
      })
    );
  };

  const addRow = () => {
    if (!activeSheet) return;
    const colsCount = activeSheet.rows[0]?.length ?? DEFAULT_SHEET_COLS;
    setSheets((prev) =>
      prev.map((s, idx) =>
        idx === activeSheetIdx
          ? { ...s, rows: [...s.rows, Array.from({ length: colsCount }, () => '')] }
          : s
      )
    );
  };

  const addColumn = () => {
    setSheets((prev) =>
      prev.map((s, idx) =>
        idx === activeSheetIdx ? { ...s, rows: s.rows.map((r) => [...r, '']) } : s
      )
    );
  };

  const deleteSelectedRow = () => {
    if (!activeSheet || activeSheet.rows.length <= 1) return;
    const targetRow = selectedCell.row;
    setSheets((prev) =>
      prev.map((s, idx) =>
        idx === activeSheetIdx
          ? { ...s, rows: s.rows.filter((_, rIdx) => rIdx !== targetRow) }
          : s
      )
    );
    setSelectedCell((prev) => ({
      ...prev,
      row: Math.min(prev.row, activeSheet.rows.length - 2),
    }));
  };

  const deleteSelectedColumn = () => {
    if (!activeSheet || (activeSheet.rows[0]?.length ?? 0) <= 1) return;
    const targetCol = selectedCell.col;
    setSheets((prev) =>
      prev.map((s, idx) =>
        idx === activeSheetIdx
          ? { ...s, rows: s.rows.map((r) => r.filter((_, cIdx) => cIdx !== targetCol)) }
          : s
      )
    );
    setSelectedCell((prev) => ({
      ...prev,
      col: Math.min(prev.col, (activeSheet.rows[0]?.length ?? 2) - 2),
    }));
  };

  const addNewSheetTab = () => {
    const newIndex = sheets.length + 1;
    setSheets((prev) => [...prev, { name: `Sheet${newIndex}`, rows: createEmptyGrid() }]);
    setActiveSheetIdx(sheets.length);
    setSelectedCell({ row: 0, col: 0 });
  };

  const deleteActiveSheetTab = () => {
    if (sheets.length <= 1) return;
    setSheets((prev) => prev.filter((_, idx) => idx !== activeSheetIdx));
    setActiveSheetIdx((prev) => Math.max(0, prev - 1));
    setSelectedCell({ row: 0, col: 0 });
  };

  const commitSheetRename = () => {
    const trimmed = sheetNameDraft.trim();
    if (trimmed) {
      setSheets((prev) =>
        prev.map((s, idx) => (idx === activeSheetIdx ? { ...s, name: trimmed } : s))
      );
    }
    setEditingSheetName(false);
  };

  const activeColStats = useMemo(() => {
    if (!activeSheet) return { filled: 0, numbers: 0, sum: 0 };
    let filled = 0;
    let numbers = 0;
    let sum = 0;
    for (let r = 0; r < activeSheet.rows.length; r++) {
      const val = evaluateSheetCell(activeSheet.rows, r, selectedCell.col);
      if (val !== '') {
        filled++;
        const num = Number(val);
        if (!Number.isNaN(num)) {
          numbers++;
          sum += num;
        }
      }
    }
    return { filled, numbers, sum: Number(sum.toFixed(4)) };
  }, [activeSheet, selectedCell.col]);

  const buildTrimmedSheet = (rows: string[][]) => {
    let lastRow = 0;
    let lastCol = 0;
    rows.forEach((r, ri) => {
      r.forEach((c, ci) => {
        if (c !== '') {
          lastRow = Math.max(lastRow, ri);
          lastCol = Math.max(lastCol, ci);
        }
      });
    });
    const evaluatedRows: (string | number)[][] = [];
    for (let r = 0; r <= lastRow; r++) {
      const rowOut: (string | number)[] = [];
      for (let c = 0; c <= lastCol; c++) {
        const raw = rows[r]?.[c] ?? '';
        const val = raw.startsWith('=') ? evaluateSheetCell(rows, r, c) : raw;
        if (val !== '' && !Number.isNaN(Number(val))) {
          rowOut.push(Number(val));
        } else {
          rowOut.push(val);
        }
      }
      evaluatedRows.push(rowOut);
    }
    return evaluatedRows;
  };

  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();
    sheets.forEach((sheet) => {
      const aoa = buildTrimmedSheet(sheet.rows);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet1');
    });
    XLSX.writeFile(wb, `${fileName || 'spreadsheet'}.xlsx`);
  };

  const exportCsv = () => {
    if (!activeSheet) return;
    const aoa = buildTrimmedSheet(activeSheet.rows);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'sheet'}-${activeSheet.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSheetJson = () => {
    if (!activeSheet) return;
    const aoa = buildTrimmedSheet(activeSheet.rows);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const json = XLSX.utils.sheet_to_json(ws);
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'sheet'}-${activeSheet.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Document Editor actions
  const execDocCommand = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (editorRef.current) {
      updateDocStats(editorRef.current);
    }
  };

  const getCurrentDocHtml = () => {
    return editorRef.current ? sanitizeHtml(editorRef.current.innerHTML) : docHtml;
  };

  const exportDocFile = () => {
    const cleanBody = getCurrentDocHtml();
    const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtmlText(fileName)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#111827;}h1{font-size:20pt;}h2{font-size:15pt;}table{border-collapse:collapse;width:100%;}td,th{border:1px solid #cbd5e1;padding:6px;}</style>
</head><body>${cleanBody}</body></html>`;
    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'document'}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportHtmlFile = () => {
    const cleanBody = getCurrentDocHtml();
    const fullHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtmlText(fileName)}</title>
<style>body{max-width:780px;margin:40px auto;padding:0 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#0f172a;}table{border-collapse:collapse;width:100%;margin:16px 0;}td,th{border:1px solid #cbd5e1;padding:8px;text-align:left;}blockquote{border-left:3px solid #6366f1;padding-left:14px;color:#475569;margin:14px 0;}</style>
</head><body>${cleanBody}</body></html>`;
    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'document'}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportTxtFile = () => {
    const text = editorRef.current?.innerText ?? '';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'document'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportDocPdf = () => {
    const text = editorRef.current?.innerText ?? '';
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 48;
    const maxWidth = pageWidth - margin * 2;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    const lines = pdf.splitTextToSize(text || ' ', maxWidth) as string[];
    let cursorY = margin;

    for (const line of lines) {
      if (cursorY > pageHeight - margin) {
        pdf.addPage();
        cursorY = margin;
      }
      pdf.text(line, margin, cursorY);
      cursorY += 16;
    }

    pdf.save(`${fileName || 'document'}.pdf`);
  };

  const selectedCellRef = `${colIndexToLetter(selectedCell.col)}${selectedCell.row + 1}`;
  const selectedRawValue = activeSheet?.rows[selectedCell.row]?.[selectedCell.col] ?? '';

  return (
    <div
      className="space-y-4"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.tsv,.ods,.docx,.doc,.html,.htm,.txt,.md"
        onChange={handleFileInput}
        className="hidden"
      />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {mode === 'empty' ? (
        <div
          className={`rounded-xl border-2 border-dashed p-10 sm:p-12 text-center transition-colors ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-400" />
          <div className="mt-4 space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Office Files Viewer & Editor
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
              Open, edit, and export spreadsheets (.xlsx, .xls, .csv, .ods) and documents (.docx, .html, .txt, .md) 100% locally in your browser. Drag & drop a file here or start from scratch.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Open Office File</span>
            </button>
            <button
              type="button"
              onClick={createNewSpreadsheet}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>New Spreadsheet</span>
            </button>
            <button
              type="button"
              onClick={createNewDocument}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>New Document</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Top Document Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {mode === 'sheet' ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                )}
                <span>{mode === 'sheet' ? 'Spreadsheet' : 'Document'}</span>
              </div>

              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                aria-label="File name"
                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 w-44 sm:w-56 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Open File</span>
              </button>
              <button
                type="button"
                onClick={createNewSpreadsheet}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>New Sheet</span>
              </button>
              <button
                type="button"
                onClick={createNewDocument}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>New Doc</span>
              </button>
            </div>
          </div>

          {mode === 'sheet' && activeSheet && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Spreadsheet Toolbar & Formula Bar */}
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Rows className="w-3.5 h-3.5" />
                    <span>+ Row</span>
                  </button>
                  <button
                    type="button"
                    onClick={addColumn}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span>+ Col</span>
                  </button>
                  <button
                    type="button"
                    onClick={deleteSelectedRow}
                    disabled={activeSheet.rows.length <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Del Row</span>
                  </button>
                  <button
                    type="button"
                    onClick={deleteSelectedColumn}
                    disabled={(activeSheet.rows[0]?.length ?? 0) <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Del Col</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={exportXlsx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export .xlsx</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>.csv</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportSheetJson}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>.json</span>
                  </button>
                </div>
              </div>

              {/* Formula Bar */}
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900">
                <span className="px-2 py-1 text-xs font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 min-w-[46px] text-center tabular-nums">
                  {selectedCellRef}
                </span>
                <span className="text-xs font-mono text-slate-400">fx</span>
                <input
                  type="text"
                  value={selectedRawValue}
                  onChange={(e) => updateCell(selectedCell.row, selectedCell.col, e.target.value)}
                  placeholder="Enter value or formula e.g. =SUM(A1:A5)"
                  aria-label="Formula bar"
                  className="flex-1 px-2.5 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Spreadsheet Grid */}
              <div className="overflow-auto max-h-[540px]">
                <table className="border-collapse w-full text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="w-11 min-w-[44px] border-b border-r border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 text-center bg-slate-100 dark:bg-slate-800" />
                      {(activeSheet.rows[0] ?? []).map((_, cIdx) => (
                        <th
                          key={cIdx}
                          className={`min-w-[116px] border-b border-r border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px] font-mono font-semibold text-center ${
                            selectedCell.col === cIdx
                              ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {colIndexToLetter(cIdx)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeSheet.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td
                          className={`border-b border-r border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] font-mono text-center select-none ${
                            selectedCell.row === rIdx
                              ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold'
                              : 'bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {rIdx + 1}
                        </td>
                        {row.map((rawVal, cIdx) => {
                          const cellKey = `${rIdx}:${cIdx}`;
                          const isSelected =
                            selectedCell.row === rIdx && selectedCell.col === cIdx;
                          const isEditing = editingCellKey === cellKey;
                          const displayValue = isEditing
                            ? rawVal
                            : evaluateSheetCell(activeSheet.rows, rIdx, cIdx);

                          return (
                            <td
                              key={cellKey}
                              className={`border-b border-r border-slate-200 dark:border-slate-800 p-0 ${
                                isSelected ? 'ring-2 ring-inset ring-indigo-500' : ''
                              }`}
                            >
                              <input
                                type="text"
                                value={displayValue}
                                onFocus={() => {
                                  setSelectedCell({ row: rIdx, col: cIdx });
                                  setEditingCellKey(cellKey);
                                }}
                                onBlur={() => {
                                  setEditingCellKey((prev) =>
                                    prev === cellKey ? null : prev
                                  );
                                }}
                                onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                                aria-label={`Cell ${colIndexToLetter(cIdx)}${rIdx + 1}`}
                                className="w-full px-2 py-1.5 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none font-mono"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Sheet Tabs & Column Stats */}
              <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {sheets.map((sheet, idx) => {
                    const isActive = idx === activeSheetIdx;
                    if (isActive && editingSheetName) {
                      return (
                        <input
                          key={`rename-${idx}`}
                          type="text"
                          value={sheetNameDraft}
                          autoFocus
                          onChange={(e) => setSheetNameDraft(e.target.value)}
                          onBlur={commitSheetRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitSheetRename();
                            if (e.key === 'Escape') setEditingSheetName(false);
                          }}
                          className="px-2 py-1 text-xs rounded border border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-28 focus:outline-none"
                        />
                      );
                    }
                    return (
                      <button
                        key={`${sheet.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          setActiveSheetIdx(idx);
                          setSelectedCell({ row: 0, col: 0 });
                        }}
                        onDoubleClick={() => {
                          setActiveSheetIdx(idx);
                          setSheetNameDraft(sheet.name);
                          setEditingSheetName(true);
                        }}
                        title="Double-click to rename sheet"
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {sheet.name}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={addNewSheetTab}
                    title="Add worksheet"
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {sheets.length > 1 && (
                    <button
                      type="button"
                      onClick={deleteActiveSheetTab}
                      title="Delete active sheet"
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-4">
                  <span>Col {colIndexToLetter(selectedCell.col)} Filled: {activeColStats.filled}</span>
                  <span>Col Sum: {activeColStats.sum}</span>
                </div>
              </div>
            </div>
          )}

          {mode === 'doc' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Document Toolbar */}
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => execDocCommand('undo')}
                    title="Undo"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('redo')}
                    title="Redo"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>

                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

                  <button
                    type="button"
                    onClick={() => execDocCommand('formatBlock', 'h1')}
                    title="Heading 1"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Heading1 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('formatBlock', 'h2')}
                    title="Heading 2"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Heading2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('formatBlock', 'p')}
                    title="Paragraph"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pilcrow className="w-4 h-4" />
                  </button>

                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

                  <button
                    type="button"
                    onClick={() => execDocCommand('bold')}
                    title="Bold"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Bold className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('italic')}
                    title="Italic"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Italic className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('underline')}
                    title="Underline"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Underline className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('strikeThrough')}
                    title="Strikethrough"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Strikethrough className="w-4 h-4" />
                  </button>

                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

                  <button
                    type="button"
                    onClick={() => execDocCommand('insertUnorderedList')}
                    title="Bullet List"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('insertOrderedList')}
                    title="Numbered List"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ListOrdered className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('formatBlock', 'blockquote')}
                    title="Blockquote"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Quote className="w-4 h-4" />
                  </button>

                  <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />

                  <button
                    type="button"
                    onClick={() => execDocCommand('justifyLeft')}
                    title="Align Left"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('justifyCenter')}
                    title="Align Center"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignCenter className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('justifyRight')}
                    title="Align Right"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <AlignRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => execDocCommand('removeFormat')}
                    title="Clear Formatting"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RemoveFormatting className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={exportDocFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export .doc</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportDocPdf}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>.pdf</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportHtmlFile}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>.html</span>
                  </button>
                  <button
                    type="button"
                    onClick={exportTxtFile}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span>.txt</span>
                  </button>
                </div>
              </div>

              {/* Paper Editing Surface */}
              <div className="p-4 sm:p-8 bg-slate-100/70 dark:bg-slate-950/70 overflow-y-auto max-h-[600px]">
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => updateDocStats(editorRef.current)}
                  className="max-w-3xl mx-auto min-h-[440px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 sm:px-10 py-8 shadow-xs text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_blockquote]:border-l-4 [&_blockquote]:border-indigo-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-slate-700 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-slate-700 [&_th]:p-2 [&_th]:bg-slate-100 dark:[&_th]:bg-slate-800"
                />
              </div>

              {/* Document Stats Bar */}
              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-end gap-4">
                <span>Words: {docStats.words}</span>
                <span>Characters: {docStats.chars}</span>
                <span>Paragraphs: {docStats.paragraphs}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
