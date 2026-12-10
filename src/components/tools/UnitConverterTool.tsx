import { ArrowLeftRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton } from '../CopyButton';

type CategoryId = 'length' | 'weight' | 'temperature' | 'volume' | 'area' | 'speed' | 'storage';

interface UnitDef {
  id: string;
  label: string;
  symbol: string;
  toBase: (val: number) => number;
  fromBase: (base: number) => number;
}

const linear = (factor: number) => ({
  toBase: (v: number) => v * factor,
  fromBase: (b: number) => b / factor,
});

const CATEGORIES: Record<CategoryId, { label: string; units: UnitDef[] }> = {
  length: {
    label: 'Length',
    units: [
      { id: 'm', label: 'Meter', symbol: 'm', ...linear(1) },
      { id: 'km', label: 'Kilometer', symbol: 'km', ...linear(1000) },
      { id: 'cm', label: 'Centimeter', symbol: 'cm', ...linear(0.01) },
      { id: 'mm', label: 'Millimeter', symbol: 'mm', ...linear(0.001) },
      { id: 'mi', label: 'Mile', symbol: 'mi', ...linear(1609.344) },
      { id: 'yd', label: 'Yard', symbol: 'yd', ...linear(0.9144) },
      { id: 'ft', label: 'Foot', symbol: 'ft', ...linear(0.3048) },
      { id: 'in', label: 'Inch', symbol: 'in', ...linear(0.0254) },
    ],
  },
  weight: {
    label: 'Weight',
    units: [
      { id: 'kg', label: 'Kilogram', symbol: 'kg', ...linear(1) },
      { id: 'g', label: 'Gram', symbol: 'g', ...linear(0.001) },
      { id: 'mg', label: 'Milligram', symbol: 'mg', ...linear(0.000001) },
      { id: 'lb', label: 'Pound', symbol: 'lb', ...linear(0.45359237) },
      { id: 'oz', label: 'Ounce', symbol: 'oz', ...linear(0.028349523125) },
      { id: 't', label: 'Metric Ton', symbol: 't', ...linear(1000) },
    ],
  },
  temperature: {
    label: 'Temperature',
    units: [
      {
        id: 'c',
        label: 'Celsius',
        symbol: '°C',
        toBase: (v) => v,
        fromBase: (b) => b,
      },
      {
        id: 'f',
        label: 'Fahrenheit',
        symbol: '°F',
        toBase: (v) => ((v - 32) * 5) / 9,
        fromBase: (b) => (b * 9) / 5 + 32,
      },
      {
        id: 'k',
        label: 'Kelvin',
        symbol: 'K',
        toBase: (v) => v - 273.15,
        fromBase: (b) => b + 273.15,
      },
    ],
  },
  volume: {
    label: 'Volume',
    units: [
      { id: 'l', label: 'Liter', symbol: 'L', ...linear(1) },
      { id: 'ml', label: 'Milliliter', symbol: 'mL', ...linear(0.001) },
      { id: 'gal', label: 'US Gallon', symbol: 'gal', ...linear(3.785411784) },
      { id: 'qt', label: 'US Quart', symbol: 'qt', ...linear(0.946352946) },
      { id: 'cup', label: 'US Cup', symbol: 'cup', ...linear(0.2365882365) },
      { id: 'floz', label: 'US Fluid Ounce', symbol: 'fl oz', ...linear(0.0295735295625) },
    ],
  },
  area: {
    label: 'Area',
    units: [
      { id: 'sqm', label: 'Square Meter', symbol: 'm²', ...linear(1) },
      { id: 'sqkm', label: 'Square Kilometer', symbol: 'km²', ...linear(1e6) },
      { id: 'ha', label: 'Hectare', symbol: 'ha', ...linear(10000) },
      { id: 'sqft', label: 'Square Foot', symbol: 'ft²', ...linear(0.09290304) },
      { id: 'ac', label: 'Acre', symbol: 'ac', ...linear(4046.8564224) },
      { id: 'sqmi', label: 'Square Mile', symbol: 'mi²', ...linear(2589988.110336) },
    ],
  },
  speed: {
    label: 'Speed',
    units: [
      { id: 'kmh', label: 'Kilometers / hour', symbol: 'km/h', ...linear(1 / 3.6) },
      { id: 'mph', label: 'Miles / hour', symbol: 'mph', ...linear(0.44704) },
      { id: 'ms', label: 'Meters / second', symbol: 'm/s', ...linear(1) },
      { id: 'kn', label: 'Knot', symbol: 'kn', ...linear(0.514444) },
    ],
  },
  storage: {
    label: 'Data Storage',
    units: [
      { id: 'b', label: 'Byte', symbol: 'B', ...linear(1) },
      { id: 'kb', label: 'Kilobyte (10³)', symbol: 'KB', ...linear(1e3) },
      { id: 'mb', label: 'Megabyte (10⁶)', symbol: 'MB', ...linear(1e6) },
      { id: 'gb', label: 'Gigabyte (10⁹)', symbol: 'GB', ...linear(1e9) },
      { id: 'tb', label: 'Terabyte (10¹²)', symbol: 'TB', ...linear(1e12) },
      { id: 'mib', label: 'Mebibyte (2²⁰)', symbol: 'MiB', ...linear(1048576) },
      { id: 'gib', label: 'Gibibyte (2³⁰)', symbol: 'GiB', ...linear(1073741824) },
    ],
  },
};

function formatConverted(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) < 1e-12) return '0';
  if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-6)) {
    return value.toExponential(Math.min(precision, 6));
  }
  const factor = Math.pow(10, precision);
  const rounded = Math.round(value * factor) / factor;
  return rounded.toLocaleString(undefined, { maximumFractionDigits: precision });
}

function rawDecimal(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) < 1e-12) return '0';
  const factor = Math.pow(10, precision);
  return String(Math.round(value * factor) / factor);
}

export function UnitConverterTool() {
  const [category, setCategory] = useState<CategoryId>('length');
  const [fromUnitId, setFromUnitId] = useState<string>('km');
  const [toUnitId, setToUnitId] = useState<string>('mi');
  const [inputValue, setInputValue] = useState<string>('10');
  const [precision, setPrecision] = useState<number>(4);

  const currentUnits = CATEGORIES[category].units;
  const fromUnit = currentUnits.find((u) => u.id === fromUnitId) || currentUnits[0];
  const toUnit = currentUnits.find((u) => u.id === toUnitId) || currentUnits[1] || currentUnits[0];

  const handleCategoryChange = (next: CategoryId) => {
    setCategory(next);
    const units = CATEGORIES[next].units;
    setFromUnitId(units[0].id);
    setToUnitId(units[1]?.id || units[0].id);
  };

  const handleSwap = () => {
    setFromUnitId(toUnit.id);
    setToUnitId(fromUnit.id);
  };

  const numericInput = parseFloat(inputValue);
  const hasValidNumber = inputValue.trim() !== '' && !Number.isNaN(numericInput) && Number.isFinite(numericInput);

  const baseValue = useMemo(() => {
    if (!hasValidNumber) return NaN;
    return fromUnit.toBase(numericInput);
  }, [hasValidNumber, fromUnit, numericInput]);

  const convertedValue = useMemo(() => {
    if (!Number.isFinite(baseValue)) return NaN;
    return toUnit.fromBase(baseValue);
  }, [baseValue, toUnit]);

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6">
        {/* Category Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(Object.keys(CATEGORIES) as CategoryId[]).map((catId) => (
              <button
                key={catId}
                type="button"
                onClick={() => handleCategoryChange(catId)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  category === catId
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {CATEGORIES[catId].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>Precision:</span>
            <select
              aria-label="Decimal precision"
              value={precision}
              onChange={(e) => setPrecision(Number(e.target.value))}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
            >
              <option value={2}>2 decimals</option>
              <option value={4}>4 decimals</option>
              <option value={6}>6 decimals</option>
            </select>
          </div>
        </div>

        {/* Conversion Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
          <div className="space-y-2">
            <label htmlFor="unit-from-val" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              From
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                id="unit-from-val"
                type="number"
                step="any"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Enter value"
                className={`${inputClass} font-mono tabular-nums text-base font-medium`}
              />
              <select
                aria-label="Source unit"
                value={fromUnit.id}
                onChange={(e) => setFromUnitId(e.target.value)}
                className={inputClass}
              >
                {currentUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-center pb-0.5">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap units"
              className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              To
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono tabular-nums text-base font-semibold text-indigo-600 dark:text-indigo-400 flex items-center justify-between gap-2 min-h-[42px]">
                <span className="truncate">
                  {hasValidNumber ? formatConverted(convertedValue, precision) : '—'}
                </span>
              </div>
              <select
                aria-label="Target unit"
                value={toUnit.id}
                onChange={(e) => setToUnitId(e.target.value)}
                className={inputClass}
              >
                {currentUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} ({u.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Formula summary + Copy */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="text-sm font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {hasValidNumber ? (
              <>
                {numericInput} {fromUnit.symbol} ={' '}
                <span className="font-semibold text-slate-900 dark:text-slate-50">
                  {formatConverted(convertedValue, precision)} {toUnit.symbol}
                </span>
              </>
            ) : (
              'Enter a numeric value to convert'
            )}
          </div>
          <CopyButton
            text={hasValidNumber ? rawDecimal(convertedValue, precision) : ''}
            label="Copy Result"
            variant="subtle"
          />
        </div>
      </div>

      {/* All Equivalents Reference Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          All {CATEGORIES[category].label} Equivalents
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Unit</th>
                <th className="py-2.5 px-4 font-medium">Symbol</th>
                <th className="py-2.5 px-4 font-medium text-right">Converted Value</th>
                <th className="py-2.5 pl-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {currentUnits.map((unit) => {
                const val = Number.isFinite(baseValue) ? unit.fromBase(baseValue) : NaN;
                const formatted = hasValidNumber ? formatConverted(val, precision) : '—';
                const copyRaw = hasValidNumber ? rawDecimal(val, precision) : '';
                return (
                  <tr
                    key={unit.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {unit.label}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {unit.symbol}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-900 dark:text-slate-100">
                      {formatted}
                    </td>
                    <td className="py-2.5 pl-4 text-right">
                      <CopyButton text={copyRaw} label="Copy" variant="subtle" disabled={!copyRaw} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
