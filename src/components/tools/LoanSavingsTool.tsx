import { useMemo, useState } from 'react';

function fmtCurrency(val: number): string {
  if (!Number.isFinite(val)) return '$0.00';
  return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function LoanSavingsTool() {
  const [tab, setTab] = useState<'loan' | 'savings'>('loan');

  // Loan state
  const [principal, setPrincipal] = useState('250000');
  const [loanRate, setLoanRate] = useState('6.25');
  const [loanYears, setLoanYears] = useState('30');
  const [extraPayment, setExtraPayment] = useState('0');

  // Savings state
  const [initialDeposit, setInitialDeposit] = useState('5000');
  const [monthlyDeposit, setMonthlyDeposit] = useState('400');
  const [annualReturn, setAnnualReturn] = useState('7');
  const [savingsYears, setSavingsYears] = useState('15');

  const loanStats = useMemo(() => {
    const P = Math.max(0, parseFloat(principal) || 0);
    const annual = Math.max(0, parseFloat(loanRate) || 0);
    const years = Math.max(1, Math.min(50, parseFloat(loanYears) || 1));
    const extra = Math.max(0, parseFloat(extraPayment) || 0);
    const n = Math.round(years * 12);
    const r = annual / 100 / 12;

    const monthlyPayment =
      r === 0 ? P / n : (P * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);

    let balance = P;
    let totalInterest = 0;
    let monthsActual = 0;
    const yearlyRows: { year: number; principalPaid: number; interestPaid: number; endingBalance: number }[] = [];

    let yrPrincipal = 0;
    let yrInterest = 0;

    for (let m = 1; m <= n && balance > 0.005; m++) {
      const interest = balance * r;
      const payment = Math.min(balance + interest, monthlyPayment + extra);
      const prin = Math.max(0, payment - interest);
      balance = Math.max(0, balance - prin);
      totalInterest += interest;
      yrPrincipal += prin;
      yrInterest += interest;
      monthsActual = m;

      if (m % 12 === 0 || balance <= 0.005) {
        yearlyRows.push({
          year: Math.ceil(m / 12),
          principalPaid: yrPrincipal,
          interestPaid: yrInterest,
          endingBalance: balance,
        });
        yrPrincipal = 0;
        yrInterest = 0;
      }
    }

    return {
      monthlyPayment,
      totalInterest,
      totalPaid: P + totalInterest,
      monthsActual,
      monthsSaved: Math.max(0, n - monthsActual),
      yearlyRows,
    };
  }, [principal, loanRate, loanYears, extraPayment]);

  const savingsStats = useMemo(() => {
    const start = Math.max(0, parseFloat(initialDeposit) || 0);
    const monthly = Math.max(0, parseFloat(monthlyDeposit) || 0);
    const annual = Math.max(0, parseFloat(annualReturn) || 0);
    const years = Math.max(1, Math.min(60, Math.round(parseFloat(savingsYears) || 1)));
    const r = annual / 100 / 12;

    let balance = start;
    let contributed = start;
    const rows: { year: number; contributed: number; interest: number; balance: number }[] = [];

    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        balance = (balance + monthly) * (1 + r);
        contributed += monthly;
      }
      rows.push({
        year: y,
        contributed,
        interest: Math.max(0, balance - contributed),
        balance,
      });
    }

    return {
      finalBalance: balance,
      totalContributed: contributed,
      totalInterest: Math.max(0, balance - contributed),
      rows,
    };
  }, [initialDeposit, monthlyDeposit, annualReturn, savingsYears]);

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setTab('loan')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'loan'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Loan & Mortgage
        </button>
        <button
          type="button"
          onClick={() => setTab('savings')}
          className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'savings'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Compound Savings
        </button>
      </div>

      {tab === 'loan' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Loan Parameters
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="loan-p" className="text-xs text-slate-600 dark:text-slate-400">
                    Loan Amount ($)
                  </label>
                  <input
                    id="loan-p"
                    type="number"
                    min={0}
                    step="1000"
                    value={principal}
                    onChange={(e) => setPrincipal(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="loan-r" className="text-xs text-slate-600 dark:text-slate-400">
                    Interest Rate (% / yr)
                  </label>
                  <input
                    id="loan-r"
                    type="number"
                    min={0}
                    step="0.05"
                    value={loanRate}
                    onChange={(e) => setLoanRate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="loan-y" className="text-xs text-slate-600 dark:text-slate-400">
                    Term (Years)
                  </label>
                  <input
                    id="loan-y"
                    type="number"
                    min={1}
                    max={50}
                    value={loanYears}
                    onChange={(e) => setLoanYears(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="loan-extra" className="text-xs text-slate-600 dark:text-slate-400">
                    Extra Monthly Payment ($)
                  </label>
                  <input
                    id="loan-extra"
                    type="number"
                    min={0}
                    step="50"
                    value={extraPayment}
                    onChange={(e) => setExtraPayment(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Base Monthly Payment
                </h2>
                <span className="font-mono tabular-nums text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                  {fmtCurrency(loanStats.monthlyPayment)}
                </span>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Total Interest</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {fmtCurrency(loanStats.totalInterest)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Total Paid</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {fmtCurrency(loanStats.totalPaid)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Payoff Duration</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.floor(loanStats.monthsActual / 12)}y {loanStats.monthsActual % 12}m
                    {loanStats.monthsSaved > 0 && (
                      <span className="ml-2 text-xs text-emerald-600 dark:text-emerald-400">
                        ({loanStats.monthsSaved} mo saved)
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Yearly Amortization Schedule
            </h2>
            <div className="max-h-[300px] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Year</th>
                    <th className="py-2 px-4 font-medium text-right">Principal Paid</th>
                    <th className="py-2 px-4 font-medium text-right">Interest Paid</th>
                    <th className="py-2 pl-4 font-medium text-right">Ending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {loanStats.yearlyRows.map((row) => (
                    <tr key={row.year}>
                      <td className="py-2 pr-4 text-slate-500 dark:text-slate-400">Year {row.year}</td>
                      <td className="py-2 px-4 text-right text-slate-900 dark:text-slate-100">
                        {fmtCurrency(row.principalPaid)}
                      </td>
                      <td className="py-2 px-4 text-right text-slate-600 dark:text-slate-400">
                        {fmtCurrency(row.interestPaid)}
                      </td>
                      <td className="py-2 pl-4 text-right font-medium text-slate-900 dark:text-slate-100">
                        {fmtCurrency(row.endingBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Savings Plan
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="sav-init" className="text-xs text-slate-600 dark:text-slate-400">
                    Starting Balance ($)
                  </label>
                  <input
                    id="sav-init"
                    type="number"
                    min={0}
                    step="100"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sav-mo" className="text-xs text-slate-600 dark:text-slate-400">
                    Monthly Contribution ($)
                  </label>
                  <input
                    id="sav-mo"
                    type="number"
                    min={0}
                    step="50"
                    value={monthlyDeposit}
                    onChange={(e) => setMonthlyDeposit(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sav-ret" className="text-xs text-slate-600 dark:text-slate-400">
                    Annual Return (% / yr)
                  </label>
                  <input
                    id="sav-ret"
                    type="number"
                    min={0}
                    step="0.25"
                    value={annualReturn}
                    onChange={(e) => setAnnualReturn(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sav-yrs" className="text-xs text-slate-600 dark:text-slate-400">
                    Years to Grow
                  </label>
                  <input
                    id="sav-yrs"
                    type="number"
                    min={1}
                    max={60}
                    value={savingsYears}
                    onChange={(e) => setSavingsYears(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Projected Balance
                </h2>
                <span className="font-mono tabular-nums text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                  {fmtCurrency(savingsStats.finalBalance)}
                </span>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Total Contributed</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {fmtCurrency(savingsStats.totalContributed)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-500 dark:text-slate-400">Compound Growth Earned</dt>
                  <dd className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    +{fmtCurrency(savingsStats.totalInterest)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Year-by-Year Growth
            </h2>
            <div className="max-h-[300px] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Year</th>
                    <th className="py-2 px-4 font-medium text-right">Total Contributed</th>
                    <th className="py-2 px-4 font-medium text-right">Interest Earned</th>
                    <th className="py-2 pl-4 font-medium text-right">Total Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {savingsStats.rows.map((row) => (
                    <tr key={row.year}>
                      <td className="py-2 pr-4 text-slate-500 dark:text-slate-400">Year {row.year}</td>
                      <td className="py-2 px-4 text-right text-slate-700 dark:text-slate-300">
                        {fmtCurrency(row.contributed)}
                      </td>
                      <td className="py-2 px-4 text-right text-emerald-600 dark:text-emerald-400">
                        +{fmtCurrency(row.interest)}
                      </td>
                      <td className="py-2 pl-4 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {fmtCurrency(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
