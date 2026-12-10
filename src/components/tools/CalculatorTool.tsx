import { Delete, History, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CopyButton } from '../CopyButton';

interface HistoryEntry {
  id: string;
  expression: string;
  result: string;
}

type AngleUnit = 'DEG' | 'RAD';

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new Error('Invalid factorial');
  if (n > 170) return Infinity;
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error('Math error');
  }
  if (Math.abs(value) < 1e-12) return '0';
  if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-7)) {
    return Number(value.toPrecision(10)).toExponential().replace(/\.?0+e/, 'e');
  }
  const rounded = Number(value.toPrecision(12));
  return String(rounded);
}

function evaluateExpression(raw: string, angleUnit: AngleUnit): string {
  const expr = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\(/g, 'sqrt(')
    .replace(/\s+/g, '');

  if (!expr) throw new Error('Empty expression');

  let pos = 0;

  const peek = () => expr[pos];
  const consume = () => expr[pos++];

  function parseExpression(): number {
    let value = parseTerm();
    while (pos < expr.length && (peek() === '+' || peek() === '-')) {
      const op = consume();
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parsePower();
    while (pos < expr.length) {
      const ch = peek();
      if (ch === '*' || ch === '/') {
        consume();
        const right = parsePower();
        if (ch === '/' && right === 0) throw new Error('Cannot divide by zero');
        value = ch === '*' ? value * right : value / right;
      } else if (ch === '(' || /[a-zA-Z]/.test(ch)) {
        // Implicit multiplication e.g. 2(3) or 2pi
        const right = parsePower();
        value = value * right;
      } else {
        break;
      }
    }
    return value;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (pos < expr.length && peek() === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let value = parsePrimary();
    while (pos < expr.length && (peek() === '%' || peek() === '!')) {
      const op = consume();
      if (op === '%') {
        value = value / 100;
      } else {
        value = factorial(value);
      }
    }
    return value;
  }

  function parsePrimary(): number {
    const ch = peek();
    if (ch === '(') {
      consume();
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Mismatched parentheses');
      consume();
      return val;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (pos < expr.length && /[0-9.]/.test(peek())) {
        const c = consume();
        if (c === '.') dotCount++;
        if (dotCount > 1) throw new Error('Invalid number');
        numStr += c;
      }
      if (numStr === '.') throw new Error('Invalid number');
      return parseFloat(numStr);
    }

    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (pos < expr.length && /[a-zA-Z]/.test(peek())) {
        ident += consume();
      }
      const lower = ident.toLowerCase();
      if (lower === 'pi') return Math.PI;
      if (lower === 'e') return Math.E;

      if (peek() !== '(') throw new Error(`Expected '(' after ${ident}`);
      consume();
      const arg = parseExpression();
      if (peek() !== ')') throw new Error('Mismatched parentheses');
      consume();

      const toRad = (v: number) => (angleUnit === 'DEG' ? (v * Math.PI) / 180 : v);
      switch (lower) {
        case 'sin':
          return Math.sin(toRad(arg));
        case 'cos':
          return Math.cos(toRad(arg));
        case 'tan': {
          const rad = toRad(arg);
          if (Math.abs(Math.cos(rad)) < 1e-12) throw new Error('Undefined');
          return Math.tan(rad);
        }
        case 'sqrt':
          if (arg < 0) throw new Error('Invalid input');
          return Math.sqrt(arg);
        case 'log':
          if (arg <= 0) throw new Error('Invalid input');
          return Math.log10(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Invalid input');
          return Math.log(arg);
        case 'abs':
          return Math.abs(arg);
        default:
          throw new Error(`Unknown function ${ident}`);
      }
    }

    throw new Error('Unexpected character');
  }

  const result = parseExpression();
  if (pos < expr.length) {
    throw new Error('Invalid syntax');
  }
  return formatNumber(result);
}

export function CalculatorTool() {
  const [expression, setExpression] = useState<string>('0');
  const [previousExpr, setPreviousExpr] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const [scientific, setScientific] = useState<boolean>(false);
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('DEG');
  const [memory, setMemory] = useState<number>(0);
  const [hasMemory, setHasMemory] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const appendToken = useCallback(
    (token: string) => {
      setError('');
      const isOperator = ['+', '−', '×', '÷', '^'].includes(token);
      setExpression((prev) => {
        if (justEvaluated) {
          setJustEvaluated(false);
          if (isOperator) {
            return prev + token;
          }
          if (token === '.') return '0.';
          return token;
        }
        if (prev === '0' && !isOperator && token !== '.' && token !== '%' && token !== ')' && token !== '!') {
          return token;
        }
        return prev + token;
      });
    },
    [justEvaluated]
  );

  const handleClear = useCallback(() => {
    setExpression('0');
    setPreviousExpr('');
    setError('');
    setJustEvaluated(false);
  }, []);

  const handleBackspace = useCallback(() => {
    setError('');
    setJustEvaluated(false);
    setExpression((prev) => {
      if (prev.length <= 1) return '0';
      // Handle multi-char function prefixes neatly
      for (const fn of ['sqrt(', 'sin(', 'cos(', 'tan(', 'log(', 'ln(', '√(']) {
        if (prev.endsWith(fn)) {
          const next = prev.slice(0, prev.length - fn.length);
          return next || '0';
        }
      }
      return prev.slice(0, -1);
    });
  }, []);

  const handleEvaluate = useCallback(() => {
    try {
      const result = evaluateExpression(expression, angleUnit);
      setPreviousExpr(expression);
      setExpression(result);
      setError('');
      setJustEvaluated(true);
      setHistory((prev) => [
        { id: `${Date.now()}-${Math.random()}`, expression, result },
        ...prev.slice(0, 19),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid expression');
    }
  }, [expression, angleUnit]);

  const handleToggleSign = useCallback(() => {
    setError('');
    setExpression((prev) => {
      if (prev === '0') return '0';
      if (prev.startsWith('-')) return prev.slice(1);
      return `-${prev}`;
    });
  }, []);

  const handleMemory = (action: 'MC' | 'MR' | 'M+' | 'M-') => {
    if (action === 'MC') {
      setMemory(0);
      setHasMemory(false);
      return;
    }
    if (action === 'MR') {
      if (!hasMemory) return;
      setError('');
      setExpression(String(memory));
      setJustEvaluated(true);
      return;
    }
    try {
      const current = Number(evaluateExpression(expression, angleUnit));
      if (!Number.isFinite(current)) return;
      setMemory((prev) => (action === 'M+' ? prev + current : prev - current));
      setHasMemory(true);
    } catch {
      // ignore if current expression isn't evaluable
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendToken(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        appendToken('.');
      } else if (e.key === '+') {
        e.preventDefault();
        appendToken('+');
      } else if (e.key === '-') {
        e.preventDefault();
        appendToken('−');
      } else if (e.key === '*') {
        e.preventDefault();
        appendToken('×');
      } else if (e.key === '/') {
        e.preventDefault();
        appendToken('÷');
      } else if (e.key === '^') {
        e.preventDefault();
        appendToken('^');
      } else if (e.key === '%' || e.key === '(' || e.key === ')') {
        e.preventDefault();
        appendToken(e.key);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEvaluate();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendToken, handleEvaluate, handleBackspace, handleClear]);

  const btnBase =
    'h-12 sm:h-13 rounded-lg font-medium text-sm sm:text-base flex items-center justify-center select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 active:scale-[0.98]';
  const btnNum = `${btnBase} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 font-mono tabular-nums`;
  const btnOp = `${btnBase} bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono`;
  const btnSci = `${btnBase} h-10 sm:h-11 text-xs sm:text-sm bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono`;
  const btnPrimary = `${btnBase} bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 font-mono font-semibold`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Calculator Panel */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        {/* Mode & Memory Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setScientific(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                !scientific
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => setScientific(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                scientific
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Scientific
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {scientific && (
              <button
                type="button"
                onClick={() => setAngleUnit((prev) => (prev === 'DEG' ? 'RAD' : 'DEG'))}
                className="px-2.5 py-1.5 text-xs font-mono font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {angleUnit}
              </button>
            )}
            <CopyButton text={expression} label="Copy" variant="subtle" />
          </div>
        </div>

        {/* Display Screen */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 text-right space-y-1.5 min-h-[116px] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 dark:text-slate-500 min-h-[18px]">
            <span>{hasMemory ? `M = ${memory}` : ''}</span>
            <span className="truncate max-w-[75%]">{previousExpr ? `${previousExpr} =` : ''}</span>
          </div>

          <div
            className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 break-all"
            aria-live="polite"
          >
            {expression}
          </div>

          <div className="min-h-[18px] text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </div>
        </div>

        {/* Memory Row */}
        <div className="grid grid-cols-4 gap-2">
          {(['MC', 'MR', 'M+', 'M-'] as const).map((mem) => (
            <button
              key={mem}
              type="button"
              onClick={() => handleMemory(mem)}
              disabled={(mem === 'MC' || mem === 'MR') && !hasMemory}
              className="py-2 text-xs font-mono font-medium rounded-lg bg-slate-100/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {mem}
            </button>
          ))}
        </div>

        {/* Scientific Row */}
        {scientific && (
          <div className="grid grid-cols-5 gap-2">
            <button type="button" onClick={() => appendToken('sin(')} className={btnSci}>sin</button>
            <button type="button" onClick={() => appendToken('cos(')} className={btnSci}>cos</button>
            <button type="button" onClick={() => appendToken('tan(')} className={btnSci}>tan</button>
            <button type="button" onClick={() => appendToken('log(')} className={btnSci}>log</button>
            <button type="button" onClick={() => appendToken('ln(')} className={btnSci}>ln</button>
            <button type="button" onClick={() => appendToken('√(')} className={btnSci}>√</button>
            <button type="button" onClick={() => appendToken('^2')} className={btnSci}>x²</button>
            <button type="button" onClick={() => appendToken('^')} className={btnSci}>xʸ</button>
            <button type="button" onClick={() => appendToken('π')} className={btnSci}>π</button>
            <button type="button" onClick={() => appendToken('e')} className={btnSci}>e</button>
            <button type="button" onClick={() => appendToken('(')} className={btnSci}>(</button>
            <button type="button" onClick={() => appendToken(')')} className={btnSci}>)</button>
            <button type="button" onClick={() => appendToken('!')} className={btnSci}>n!</button>
            <button type="button" onClick={() => appendToken('abs(')} className={btnSci}>|x|</button>
            <button type="button" onClick={handleToggleSign} className={btnSci}>+/−</button>
          </div>
        )}

        {/* Standard Keypad */}
        <div className="grid grid-cols-4 gap-2.5">
          <button type="button" onClick={handleClear} className={`${btnOp} text-rose-600 dark:text-rose-400`}>
            AC
          </button>
          <button type="button" onClick={handleBackspace} className={btnOp} aria-label="Backspace">
            <Delete className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => appendToken('%')} className={btnOp}>
            %
          </button>
          <button type="button" onClick={() => appendToken('÷')} className={btnOp}>
            ÷
          </button>

          <button type="button" onClick={() => appendToken('7')} className={btnNum}>7</button>
          <button type="button" onClick={() => appendToken('8')} className={btnNum}>8</button>
          <button type="button" onClick={() => appendToken('9')} className={btnNum}>9</button>
          <button type="button" onClick={() => appendToken('×')} className={btnOp}>×</button>

          <button type="button" onClick={() => appendToken('4')} className={btnNum}>4</button>
          <button type="button" onClick={() => appendToken('5')} className={btnNum}>5</button>
          <button type="button" onClick={() => appendToken('6')} className={btnNum}>6</button>
          <button type="button" onClick={() => appendToken('−')} className={btnOp}>−</button>

          <button type="button" onClick={() => appendToken('1')} className={btnNum}>1</button>
          <button type="button" onClick={() => appendToken('2')} className={btnNum}>2</button>
          <button type="button" onClick={() => appendToken('3')} className={btnNum}>3</button>
          <button type="button" onClick={() => appendToken('+')} className={btnOp}>+</button>

          <button type="button" onClick={handleToggleSign} className={btnNum}>+/−</button>
          <button type="button" onClick={() => appendToken('0')} className={btnNum}>0</button>
          <button type="button" onClick={() => appendToken('.')} className={btnNum}>.</button>
          <button type="button" onClick={handleEvaluate} className={btnPrimary}>=</button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Keyboard supported: numbers, +, -, *, /, ^, %, Enter to calculate, Esc to clear.
        </p>
      </div>

      {/* History Tape */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Calculation History
            </h2>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="py-12 text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
            <RotateCcw className="w-5 h-5 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              No calculations yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed calculations will appear here so you can reuse or copy any result.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 max-h-[460px] overflow-y-auto">
            {history.map((item) => (
              <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setExpression(item.result);
                    setPreviousExpr(item.expression);
                    setJustEvaluated(true);
                    setError('');
                  }}
                  className="text-left min-w-0 flex-1 group cursor-pointer"
                >
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    {item.expression} =
                  </div>
                  <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                    {item.result}
                  </div>
                </button>
                <CopyButton text={item.result} label="Copy" variant="subtle" />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
