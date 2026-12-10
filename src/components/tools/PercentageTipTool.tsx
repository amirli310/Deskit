import { useState } from 'react';
import { CopyButton } from '../CopyButton';

type TabMode = 'percent' | 'tip' | 'discount';

function fmt(val: number): string {
  if (!Number.isFinite(val)) return '—';
  return val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function fmtMoney(val: number): string {
  if (!Number.isFinite(val)) return '$0.00';
  return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PercentageTipTool() {
  const [tab, setTab] = useState<TabMode>('percent');

  // Percentage Math states
  const [pctX, setPctX] = useState('15');
  const [pctY, setPctY] = useState('240');

  const [partA, setPartA] = useState('45');
  const [wholeB, setWholeB] = useState('180');

  const [fromVal, setFromVal] = useState('120');
  const [toVal, setToVal] = useState('150');

  // Tip & Split Bill states
  const [billAmount, setBillAmount] = useState('84.50');
  const [tipPercent, setTipPercent] = useState('18');
  const [peopleCount, setPeopleCount] = useState('2');
  const [roundUpPerPerson, setRoundUpPerPerson] = useState(false);

  // Discount states
  const [origPrice, setOrigPrice] = useState('120');
  const [discountPct, setDiscountPct] = useState('25');
  const [taxPct, setTaxPct] = useState('8.25');

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

  // Calculations
  const resPctOf = ((parseFloat(pctX) || 0) / 100) * (parseFloat(pctY) || 0);
  const resWhatPct = parseFloat(wholeB) ? ((parseFloat(partA) || 0) / parseFloat(wholeB)) * 100 : NaN;
  const resPctChange = parseFloat(fromVal)
    ? (((parseFloat(toVal) || 0) - parseFloat(fromVal)) / Math.abs(parseFloat(fromVal))) * 100
    : NaN;

  const bill = Math.max(0, parseFloat(billAmount) || 0);
  const tipRate = Math.max(0, parseFloat(tipPercent) || 0);
  const people = Math.max(1, Math.floor(parseFloat(peopleCount) || 1));
  const tipAmount = bill * (tipRate / 100);
  const totalBill = bill + tipAmount;
  const rawPerPerson = totalBill / people;
  const perPerson = roundUpPerPerson ? Math.ceil(rawPerPerson) : rawPerPerson;

  const price = Math.max(0, parseFloat(origPrice) || 0);
  const disc = Math.min(100, Math.max(0, parseFloat(discountPct) || 0));
  const tax = Math.max(0, parseFloat(taxPct) || 0);
  const savings = price * (disc / 100);
  const afterDiscount = price - savings;
  const taxAmount = afterDiscount * (tax / 100);
  const finalPrice = afterDiscount + taxAmount;

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        {(
          [
            { id: 'percent', label: 'Percentage Math' },
            { id: 'tip', label: 'Tip & Bill Splitter' },
            { id: 'discount', label: 'Discount & Tax' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              tab === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'percent' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Card 1: What is X% of Y? */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              What is X% of Y?
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">Percent (%)</label>
                <input
                  type="number"
                  step="any"
                  value={pctX}
                  onChange={(e) => setPctX(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">Of Number</label>
                <input
                  type="number"
                  step="any"
                  value={pctY}
                  onChange={(e) => setPctY(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Result</div>
                <div className="text-2xl font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                  {fmt(resPctOf)}
                </div>
              </div>
              <CopyButton text={String(Number(resPctOf.toFixed(4)))} variant="subtle" />
            </div>
          </div>

          {/* Card 2: X is what % of Y? */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              X is what % of Y?
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">Part (X)</label>
                <input
                  type="number"
                  step="any"
                  value={partA}
                  onChange={(e) => setPartA(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">Whole (Y)</label>
                <input
                  type="number"
                  step="any"
                  value={wholeB}
                  onChange={(e) => setWholeB(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Percentage</div>
                <div className="text-2xl font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
                  {Number.isFinite(resWhatPct) ? `${fmt(resWhatPct)}%` : '—'}
                </div>
              </div>
              <CopyButton
                text={Number.isFinite(resWhatPct) ? `${Number(resWhatPct.toFixed(4))}%` : ''}
                variant="subtle"
              />
            </div>
          </div>

          {/* Card 3: Percentage Change */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Percentage Change
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">From</label>
                <input
                  type="number"
                  step="any"
                  value={fromVal}
                  onChange={(e) => setFromVal(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500 dark:text-slate-400">To</label>
                <input
                  type="number"
                  step="any"
                  value={toVal}
                  onChange={(e) => setToVal(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Change</div>
                <div
                  className={`text-2xl font-mono tabular-nums font-semibold ${
                    resPctChange > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : resPctChange < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {Number.isFinite(resPctChange)
                    ? `${resPctChange > 0 ? '+' : ''}${fmt(resPctChange)}%`
                    : '—'}
                </div>
              </div>
              <CopyButton
                text={Number.isFinite(resPctChange) ? `${Number(resPctChange.toFixed(4))}%` : ''}
                variant="subtle"
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'tip' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="bill-amt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Bill Subtotal
                </label>
                <input
                  id="bill-amt"
                  type="number"
                  min={0}
                  step="0.01"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="people-cnt" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Split Between (People)
                </label>
                <input
                  id="people-cnt"
                  type="number"
                  min={1}
                  step={1}
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="tip-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tip Percentage
              </label>
              <div className="flex flex-wrap gap-2">
                {['10', '15', '18', '20', '25'].map((presetTip) => (
                  <button
                    key={presetTip}
                    type="button"
                    onClick={() => setTipPercent(presetTip)}
                    className={`px-3.5 py-2 text-xs font-mono font-medium rounded-lg border cursor-pointer ${
                      tipPercent === presetTip
                        ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {presetTip}%
                  </button>
                ))}
                <input
                  id="tip-pct"
                  type="number"
                  min={0}
                  step="0.5"
                  value={tipPercent}
                  onChange={(e) => setTipPercent(e.target.value)}
                  aria-label="Custom tip percentage"
                  className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={roundUpPerPerson}
                onChange={(e) => setRoundUpPerPerson(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Round up per-person share to nearest dollar</span>
            </label>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bill Summary
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-3 flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Tip Amount ({tipRate}%)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {fmtMoney(tipAmount)}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Total Bill</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {fmtMoney(totalBill)}
                </dd>
              </div>
              <div className="py-4 flex items-center justify-between">
                <dt className="font-medium text-slate-900 dark:text-slate-100">
                  Per Person ({people})
                </dt>
                <dd className="text-2xl font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                  {fmtMoney(perPerson)}
                </dd>
              </div>
            </dl>
            <CopyButton
              text={`Total: ${fmtMoney(totalBill)} | Tip: ${fmtMoney(tipAmount)} | Per person (${people}): ${fmtMoney(perPerson)}`}
              label="Copy Breakdown"
              variant="subtle"
              className="w-full"
            />
          </div>
        </div>
      )}

      {tab === 'discount' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="orig-price" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Original Price
                </label>
                <input
                  id="orig-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={origPrice}
                  onChange={(e) => setOrigPrice(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="disc-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Discount (%)
                </label>
                <input
                  id="disc-pct"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={discountPct}
                  onChange={(e) => setDiscountPct(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tax-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sales Tax (%)
                </label>
                <input
                  id="tax-pct"
                  type="number"
                  min={0}
                  step="any"
                  value={taxPct}
                  onChange={(e) => setTaxPct(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Final Price Breakdown
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">You Save</dt>
                <dd className="font-mono tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                  −{fmtMoney(savings)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Sale Price (Pre-tax)</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {fmtMoney(afterDiscount)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Estimated Tax</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  +{fmtMoney(taxAmount)}
                </dd>
              </div>
              <div className="py-3.5 flex items-center justify-between">
                <dt className="font-medium text-slate-900 dark:text-slate-100">Final Total</dt>
                <dd className="text-2xl font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                  {fmtMoney(finalPrice)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
