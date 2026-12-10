import { ArrowDown, ArrowUp, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { CopyButton } from '../CopyButton';

const SAMPLE_CSV = `Name,Role,Department,Location,Years
Maya Lin,Product Designer,Design,San Francisco,5
Devon Brooks,Frontend Engineer,Engineering,New York,4
Sora Takahashi,Data Analyst,Operations,Tokyo,6
Liam O'Connor,QA Lead,Engineering,Dublin,7
Priya Patel,Tech Writer,Product,London,3`;

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function serializeCsv(rows: string[][], delimiter = ','): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          if (cell.includes('"') || cell.includes(delimiter) || cell.includes('\n')) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(delimiter)
    )
    .join('\n');
}

export function CsvViewerTool() {
  const [delimiter, setDelimiter] = useState<',' | '\t' | ';'>(',');
  const [rows, setRows] = useState<string[][]>(() => parseDelimited(SAMPLE_CSV, ','));
  const [rawMode, setRawMode] = useState(false);
  const [rawDraft, setRawDraft] = useState(SAMPLE_CSV);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const headers = rows[0] ?? [];
  const bodyRows = rows.slice(1);

  const colCount = useMemo(
    () => Math.max(1, ...rows.map((r) => r.length)),
    [rows]
  );

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const detected: ',' | '\t' | ';' = file.name.endsWith('.tsv')
        ? '\t'
        : content.split('\n')[0]?.includes('\t')
          ? '\t'
          : ',';
      setDelimiter(detected);
      setRawDraft(content);
      setRows(parseDelimited(content, detected));
      setSortCol(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleRawMode = (nextRaw: boolean) => {
    if (nextRaw) {
      setRawDraft(serializeCsv(rows, delimiter));
      setRawMode(true);
    } else {
      setRows(parseDelimited(rawDraft, delimiter));
      setRawMode(false);
      setSortCol(null);
    }
  };

  const updateCell = (rowIndex: number, colIndex: number, value: string) => {
    setRows((prev) =>
      prev.map((r, rIdx) => {
        if (rIdx !== rowIndex) return r;
        const padded = Array.from({ length: colCount }, (_, c) => r[c] ?? '');
        padded[colIndex] = value;
        return padded;
      })
    );
  };

  const addRow = () => {
    setRows((prev) => [...prev, Array.from({ length: colCount }, () => '')]);
  };

  const deleteRow = (actualRowIndex: number) => {
    setRows((prev) => prev.filter((_, idx) => idx !== actualRowIndex));
  };

  const handleSort = (colIdx: number) => {
    if (sortCol === colIdx) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colIdx);
      setSortDir('asc');
    }
  };

  const displayedRows = useMemo(() => {
    const indexed = bodyRows.map((row, idx) => ({ row, actualIndex: idx + 1 }));
    const q = search.trim().toLowerCase();
    const filtered = q
      ? indexed.filter((item) => item.row.some((cell) => cell.toLowerCase().includes(q)))
      : indexed;

    if (sortCol === null) return filtered;

    return [...filtered].sort((a, b) => {
      const av = (a.row[sortCol] ?? '').trim();
      const bv = (b.row[sortCol] ?? '').trim();
      const an = Number(av);
      const bn = Number(bv);
      const cmp =
        av !== '' && bv !== '' && !Number.isNaN(an) && !Number.isNaN(bn)
          ? an - bn
          : av.localeCompare(bv);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [bodyRows, search, sortCol, sortDir]);

  const jsonOutput = useMemo(() => {
    const objects = bodyRows.map((row) => {
      const obj: Record<string, string> = {};
      for (let i = 0; i < colCount; i++) {
        const key = headers[i]?.trim() || `column_${i + 1}`;
        obj[key] = row[i] ?? '';
      }
      return obj;
    });
    return JSON.stringify(objects, null, 2);
  }, [headers, bodyRows, colCount]);

  const csvOutput = useMemo(() => serializeCsv(rows, delimiter), [rows, delimiter]);

  const downloadCsv = () => {
    const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'table-export.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => toggleRawMode(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                !rawMode
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Table View
            </button>
            <button
              type="button"
              onClick={() => toggleRawMode(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                rawMode
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Raw CSV
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Open CSV/TSV</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />

          <select
            aria-label="Delimiter"
            value={delimiter}
            onChange={(e) => {
              const nextDel = e.target.value as ',' | '\t' | ';';
              setDelimiter(nextDel);
              if (rawMode) {
                setRows(parseDelimited(rawDraft, nextDel));
              }
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value=",">Comma (,)</option>
            <option value="&#9;">Tab (TSV)</option>
            <option value=";">Semicolon (;)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={jsonOutput} label="Copy JSON" variant="subtle" />
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {rawMode ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Paste CSV or TSV text below, then switch back to Table View.</span>
            <button
              type="button"
              onClick={() => {
                setRawDraft(SAMPLE_CSV);
                setRows(parseDelimited(SAMPLE_CSV, ','));
              }}
              className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Load sample
            </button>
          </div>
          <textarea
            rows={14}
            value={rawDraft}
            onChange={(e) => setRawDraft(e.target.value)}
            spellCheck={false}
            aria-label="Raw CSV data"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rows..."
                aria-label="Filter table rows"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>
                {displayedRows.length} rows · {colCount} cols
              </span>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-sans font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No tabular data loaded. Switch to Raw CSV or open a file.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 z-10">
                  <tr>
                    <th className="py-2.5 px-3 font-mono text-xs text-slate-400 w-10">#</th>
                    {Array.from({ length: colCount }, (_, colIdx) => (
                      <th key={colIdx} className="py-2 px-3 font-semibold text-slate-700 dark:text-slate-200">
                        <div className="flex items-center justify-between gap-1.5">
                          <input
                            type="text"
                            value={headers[colIdx] ?? ''}
                            onChange={(e) => updateCell(0, colIdx, e.target.value)}
                            aria-label={`Column ${colIdx + 1} header`}
                            className="bg-transparent font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:underline min-w-[80px] w-full"
                          />
                          <button
                            type="button"
                            onClick={() => handleSort(colIdx)}
                            aria-label={`Sort by ${headers[colIdx] || `column ${colIdx + 1}`}`}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer shrink-0"
                          >
                            {sortCol === colIdx && sortDir === 'desc' ? (
                              <ArrowDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            ) : (
                              <ArrowUp
                                className={`w-3.5 h-3.5 ${
                                  sortCol === colIdx ? 'text-indigo-600 dark:text-indigo-400' : ''
                                }`}
                              />
                            )}
                          </button>
                        </div>
                      </th>
                    ))}
                    <th className="py-2 px-3 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {displayedRows.map(({ row, actualIndex }) => (
                    <tr key={actualIndex} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-mono text-xs tabular-nums text-slate-400">
                        {actualIndex}
                      </td>
                      {Array.from({ length: colCount }, (_, colIdx) => (
                        <td key={colIdx} className="py-1.5 px-3">
                          <input
                            type="text"
                            value={row[colIdx] ?? ''}
                            onChange={(e) => updateCell(actualIndex, colIdx, e.target.value)}
                            className="w-full min-w-[90px] bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none focus:bg-indigo-50/50 dark:focus:bg-indigo-950/30 rounded px-1.5 py-1"
                          />
                        </td>
                      ))}
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRow(actualIndex)}
                          aria-label={`Delete row ${actualIndex}`}
                          className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
