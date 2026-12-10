import { Flag, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type Mode = 'timer' | 'stopwatch';

interface Lap {
  number: number;
  lapMs: number;
  totalMs: number;
}

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatStopwatch(ms: number): string {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(m)}:${pad(s)}.${pad(cs)}`;
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.5);
    });
  } catch {
    // Ignore audio context errors if blocked
  }
}

export function TimerStopwatchTool() {
  const [mode, setMode] = useState<Mode>('timer');

  // Countdown Timer state
  const [durationMs, setDurationMs] = useState(5 * 60 * 1000);
  const [remainingMs, setRemainingMs] = useState(5 * 60 * 1000);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [customMin, setCustomMin] = useState('5');
  const [customSec, setCustomSec] = useState('0');
  const timerEndRef = useRef<number>(0);

  // Stopwatch state
  const [swElapsed, setSwElapsed] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<Lap[]>([]);
  const swStartRef = useRef<number>(0);
  const swAccumRef = useRef<number>(0);

  // Countdown effect
  useEffect(() => {
    if (!timerRunning) return;
    timerEndRef.current = performance.now() + remainingMs;

    const id = window.setInterval(() => {
      const left = timerEndRef.current - performance.now();
      if (left <= 0) {
        setRemainingMs(0);
        setTimerRunning(false);
        setTimerFinished(true);
        if (soundEnabled) playChime();
        window.clearInterval(id);
      } else {
        setRemainingMs(left);
      }
    }, 50);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, soundEnabled]);

  // Stopwatch effect
  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now();

    let rafId = 0;
    const tick = () => {
      setSwElapsed(swAccumRef.current + (performance.now() - swStartRef.current));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(rafId);
  }, [swRunning]);

  const selectPresetMinutes = (mins: number) => {
    const ms = mins * 60 * 1000;
    setTimerRunning(false);
    setTimerFinished(false);
    setDurationMs(ms);
    setRemainingMs(ms);
    setCustomMin(String(mins));
    setCustomSec('0');
  };

  const applyCustomTimer = useCallback(() => {
    const m = Math.max(0, Math.min(999, parseInt(customMin || '0', 10) || 0));
    const s = Math.max(0, Math.min(59, parseInt(customSec || '0', 10) || 0));
    const total = (m * 60 + s) * 1000;
    if (total <= 0) return;
    setTimerRunning(false);
    setTimerFinished(false);
    setDurationMs(total);
    setRemainingMs(total);
  }, [customMin, customSec]);

  const resetTimer = () => {
    setTimerRunning(false);
    setTimerFinished(false);
    setRemainingMs(durationMs);
  };

  const toggleStopwatch = () => {
    if (swRunning) {
      swAccumRef.current += performance.now() - swStartRef.current;
      setSwRunning(false);
    } else {
      setSwRunning(true);
    }
  };

  const resetStopwatch = () => {
    setSwRunning(false);
    swAccumRef.current = 0;
    setSwElapsed(0);
    setLaps([]);
  };

  const recordLap = () => {
    const prevTotal = laps.length > 0 ? laps[0].totalMs : 0;
    const currentTotal = swElapsed;
    setLaps((prev) => [
      {
        number: prev.length + 1,
        lapMs: Math.max(0, currentTotal - prevTotal),
        totalMs: currentTotal,
      },
      ...prev,
    ]);
  };

  const progress = durationMs > 0 ? Math.max(0, Math.min(100, (remainingMs / durationMs) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode('timer')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'timer'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Countdown Timer
          </button>
          <button
            type="button"
            onClick={() => setMode('stopwatch')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              mode === 'stopwatch'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Stopwatch
          </button>
        </div>

        {mode === 'timer' && (
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'Chime On' : 'Chime Muted'}</span>
          </button>
        )}
      </div>

      {mode === 'timer' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-4 py-4">
              <div
                className={`font-mono tabular-nums text-5xl sm:text-6xl font-bold tracking-tight ${
                  timerFinished
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                {formatTimer(remainingMs)}
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    timerFinished ? 'bg-emerald-500' : 'bg-indigo-600 dark:bg-indigo-500'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>

              {timerFinished && (
                <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  Time is up
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (remainingMs === 0) resetTimer();
                  setTimerFinished(false);
                  setTimerRunning((r) => !r);
                }}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 cursor-pointer"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{timerRunning ? 'Pause' : remainingMs === 0 ? 'Restart' : 'Start'}</span>
              </button>

              <button
                type="button"
                onClick={resetTimer}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Quick Presets
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {[1, 5, 10, 15, 25, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => selectPresetMinutes(mins)}
                    className={`py-2 text-xs font-mono font-medium rounded-lg border cursor-pointer ${
                      durationMs === mins * 60 * 1000
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 dark:border-indigo-500'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Custom Duration
              </h3>
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label htmlFor="timer-min" className="text-xs text-slate-500 dark:text-slate-400">
                    Minutes
                  </label>
                  <input
                    id="timer-min"
                    type="number"
                    min={0}
                    max={999}
                    value={customMin}
                    onChange={(e) => setCustomMin(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <label htmlFor="timer-sec" className="text-xs text-slate-500 dark:text-slate-400">
                    Seconds
                  </label>
                  <input
                    id="timer-sec"
                    type="number"
                    min={0}
                    max={59}
                    value={customSec}
                    onChange={(e) => setCustomSec(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={applyCustomTimer}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                >
                  Set
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
            <div className="py-6 text-center">
              <div className="font-mono tabular-nums text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                {formatStopwatch(swElapsed)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={toggleStopwatch}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 dark:hover:bg-indigo-600 cursor-pointer"
              >
                {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{swRunning ? 'Pause' : swElapsed > 0 ? 'Resume' : 'Start'}</span>
              </button>

              <button
                type="button"
                onClick={recordLap}
                disabled={!swRunning && swElapsed === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>Lap</span>
              </button>

              <button
                type="button"
                onClick={resetStopwatch}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recorded Laps
            </h2>
            {laps.length === 0 ? (
              <div className="py-10 text-center border-t border-slate-100 dark:border-slate-800">
                <p className="text-sm text-slate-600 dark:text-slate-300">No laps recorded yet</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Start the stopwatch and click Lap to mark split times.
                </p>
              </div>
            ) : (
              <div className="max-h-[320px] overflow-y-auto border-t border-slate-100 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-2 font-medium">Lap</th>
                      <th className="py-2 font-medium text-right">Split</th>
                      <th className="py-2 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {laps.map((lap) => (
                      <tr key={lap.number}>
                        <td className="py-2.5 text-slate-500 dark:text-slate-400">
                          #{String(lap.number).padStart(2, '0')}
                        </td>
                        <td className="py-2.5 text-right text-slate-900 dark:text-slate-100">
                          {formatStopwatch(lap.lapMs)}
                        </td>
                        <td className="py-2.5 text-right text-slate-600 dark:text-slate-400">
                          {formatStopwatch(lap.totalMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
