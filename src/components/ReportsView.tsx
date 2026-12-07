import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Sale } from '../types/store';
import { downloadCsv, formatNpr, round2 } from '../utils/formatters';
import {
  formatBsShort,
  getAvailableFiscalYears,
  getCurrentFiscalYear,
  getFiscalYearMonths,
} from '../utils/nepaliDate';
import { NepalInvoiceModal } from './NepalInvoiceModal';

export type ReportMode = 'monthly' | 'profit' | 'due' | 'history';

export const ReportsView: React.FC<{ mode: ReportMode; onBack: () => void }> = ({
  mode,
  onBack,
}) => {
  const { store, sales, salesReturns, purchases, customers, suppliers, products } = useStore();

  const defaultFy = store?.currentFiscalYear || getCurrentFiscalYear();
  const [fiscalYear, setFiscalYear] = useState(defaultFy);
  const [monthKey, setMonthKey] = useState<string>('ALL'); // "ALL" or "YYYY-MM"
  const [billFilter, setBillFilter] = useState<'vat' | 'pan' | 'all'>('vat');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);

  const fyOptions = useMemo(() => getAvailableFiscalYears(), []);
  const fyMonths = useMemo(() => getFiscalYearMonths(fiscalYear), [fiscalYear]);

  const matchesPeriod = (fy: string, bsYear: number, bsMonth: number) => {
    if (fy !== fiscalYear) return false;
    if (monthKey === 'ALL') return true;
    const key = `${bsYear}-${String(bsMonth).padStart(2, '0')}`;
    return key === monthKey;
  };

  // --- MONTHLY VAT & PAN REPORT DATA ---
  const monthlyData = useMemo(() => {
    const periodSales = sales.filter(
      (s) =>
        matchesPeriod(s.fiscalYear, s.bsYear, s.bsMonth) &&
        (billFilter === 'all' || s.billType === billFilter)
    );
    const periodReturns = salesReturns.filter(
      (r) =>
        matchesPeriod(r.fiscalYear, r.bsYear, r.bsMonth) &&
        (billFilter === 'all' || r.originalBillType === billFilter)
    );

    const subtotal = round2(periodSales.reduce((a, s) => a + s.subtotal, 0));
    const discount = round2(periodSales.reduce((a, s) => a + s.discount, 0));
    const nonTaxable = round2(periodSales.reduce((a, s) => a + s.nonTaxableAmount, 0));
    const taxable = round2(periodSales.reduce((a, s) => a + s.taxableAmount, 0));
    const vatCollected = round2(periodSales.reduce((a, s) => a + s.vatAmount, 0));
    const grossTotal = round2(periodSales.reduce((a, s) => a + s.grandTotal, 0));

    const returnSubtotal = round2(periodReturns.reduce((a, r) => a + r.subtotal, 0));
    const returnVat = round2(periodReturns.reduce((a, r) => a + r.vatReversed, 0));
    const returnTotal = round2(periodReturns.reduce((a, r) => a + r.totalRefund, 0));

    return {
      periodSales,
      periodReturns,
      subtotal,
      discount,
      nonTaxable,
      taxable,
      vatCollected,
      grossTotal,
      returnSubtotal,
      returnVat,
      returnTotal,
      netVatPayable: round2(vatCollected - returnVat),
      netSalesTotal: round2(grossTotal - returnTotal),
    };
  }, [sales, salesReturns, fiscalYear, monthKey, billFilter]);

  // --- PROFIT & MARGIN REPORT (Weighted Average Purchase Cost + Total Purchase vs Sales) ---
  const profitData = useMemo(() => {
    const periodSales = sales.filter((s) => matchesPeriod(s.fiscalYear, s.bsYear, s.bsMonth));
    const periodReturns = salesReturns.filter((r) =>
      matchesPeriod(r.fiscalYear, r.bsYear, r.bsMonth)
    );
    const periodPurchases = purchases.filter((p) =>
      matchesPeriod(p.fiscalYear, p.bsYear, p.bsMonth)
    );

    const totalSalesExVat = round2(
      periodSales.reduce((a, s) => a + s.taxableAmount + s.nonTaxableAmount, 0) -
        periodReturns.reduce((a, r) => a + r.subtotal, 0)
    );
    const totalSalesInclVat = round2(
      periodSales.reduce((a, s) => a + s.grandTotal, 0) -
        periodReturns.reduce((a, r) => a + r.totalRefund, 0)
    );
    const totalCogsAvg = round2(
      periodSales.reduce((a, s) => a + s.totalCost, 0) -
        periodReturns.reduce((a, r) => a + r.costReversed, 0)
    );
    const avgCostProfit = round2(totalSalesExVat - totalCogsAvg);
    const marginPercent =
      totalSalesExVat > 0 ? round2((avgCostProfit / totalSalesExVat) * 100) : 0;

    const totalPurchases = round2(periodPurchases.reduce((a, p) => a + p.grandTotal, 0));
    const cashflowDiff = round2(totalSalesInclVat - totalPurchases);

    // Per-product weighted average profitability
    const map: Record<
      string,
      {
        productId: string;
        name: string;
        qtySold: number;
        revenueExVat: number;
        cogs: number;
        profit: number;
        currentAvgCost: number;
      }
    > = {};

    const prodMap = Object.fromEntries(products.map((p) => [p.id, p]));

    periodSales.forEach((s) => {
      const discRatio = s.subtotal > 0 ? s.discount / s.subtotal : 0;
      s.items.forEach((it) => {
        const netRev = round2(it.qty * it.unitPrice * (1 - discRatio));
        const cost = round2(it.qty * it.costAtSale);
        if (!map[it.productId]) {
          map[it.productId] = {
            productId: it.productId,
            name: it.name,
            qtySold: 0,
            revenueExVat: 0,
            cogs: 0,
            profit: 0,
            currentAvgCost: prodMap[it.productId]?.avgPurchasePrice || it.costAtSale,
          };
        }
        map[it.productId].qtySold += it.qty;
        map[it.productId].revenueExVat = round2(map[it.productId].revenueExVat + netRev);
        map[it.productId].cogs = round2(map[it.productId].cogs + cost);
        map[it.productId].profit = round2(map[it.productId].revenueExVat - map[it.productId].cogs);
      });
    });

    periodReturns.forEach((r) => {
      r.items.forEach((it) => {
        if (!map[it.productId]) return;
        map[it.productId].qtySold -= it.returnQty;
        map[it.productId].revenueExVat = round2(map[it.productId].revenueExVat - it.lineSubtotal);
        map[it.productId].cogs = round2(map[it.productId].cogs - it.returnQty * it.costAtSale);
        map[it.productId].profit = round2(map[it.productId].revenueExVat - map[it.productId].cogs);
      });
    });

    const productRows = Object.values(map).sort((a, b) => b.profit - a.profit);

    return {
      totalSalesExVat,
      totalSalesInclVat,
      totalCogsAvg,
      avgCostProfit,
      marginPercent,
      totalPurchases,
      cashflowDiff,
      productRows,
    };
  }, [sales, salesReturns, purchases, products, fiscalYear, monthKey]);

  // --- SALES HISTORY FILTER ---
  const historySales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (billFilter !== 'all' && s.billType !== billFilter) return false;
      if (!q) return true;
      return (
        s.billNumber.toLowerCase().includes(q) ||
        s.customerSnapshot.name.toLowerCase().includes(q) ||
        s.customerSnapshot.businessName.toLowerCase().includes(q) ||
        s.bsDate.includes(q)
      );
    });
  }, [sales, billFilter, searchQuery]);

  const exportMonthlyCsv = () => {
    const headers = [
      'Bill No',
      'Type',
      'Nepali Date (BS)',
      'Fiscal Year',
      'Buyer Name',
      'Buyer VAT/PAN',
      'Sub-Total',
      'Discount',
      'Non-Taxable',
      'Taxable',
      'VAT 13%',
      'Grand Total',
      'Payment Mode',
      'Status',
    ];
    const rows = monthlyData.periodSales.map((s) => [
      s.billNumber,
      s.billType.toUpperCase(),
      s.bsDate,
      s.fiscalYear,
      s.customerSnapshot.businessName || s.customerSnapshot.name,
      s.customerSnapshot.vatPanNo || '',
      s.subtotal,
      s.discount,
      s.nonTaxableAmount,
      s.taxableAmount,
      s.vatAmount,
      s.grandTotal,
      s.paymentMode.toUpperCase(),
      s.status,
    ]);
    downloadCsv(
      `PIHU_POS_${billFilter.toUpperCase()}_Register_${fiscalYear.replace('/', '-')}_${monthKey}.csv`,
      headers,
      rows
    );
  };

  const exportDueCsv = () => {
    const headers = [
      'Customer / Business',
      'Type',
      'Phone',
      'VAT/PAN',
      'Opening Balance',
      'Credit Limit',
      'Current Due (NPR)',
    ];
    const rows = customers
      .filter((c) => c.currentDue !== 0)
      .map((c) => [
        c.businessName || c.name,
        c.customerType,
        c.phone || c.businessPhone,
        c.vatPanNo,
        c.openingBalance,
        c.creditLimit,
        c.currentDue,
      ]);
    downloadCsv(`PIHU_POS_Customer_Due_Report_${fiscalYear.replace('/', '-')}.csv`, headers, rows);
  };

  const titleByMode: Record<ReportMode, string> = {
    monthly: 'Monthly VAT & PAN Register',
    profit: 'Profit & Margin Report (Weighted Avg Cost)',
    due: 'Due Report (Receivables & Payables)',
    history: 'Sales Bills Archive',
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{titleByMode[mode]}</h1>
            <p className="text-xs text-slate-500">
              Nepal Fiscal Year starts Shrawan 1 · All dates in Bikram Sambat (BS)
            </p>
          </div>
        </div>

        {(mode === 'monthly' || mode === 'due') && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={mode === 'monthly' ? exportMonthlyCsv : exportDueCsv}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        )}
      </div>

      {/* Period Filters for Monthly & Profit modes */}
      {(mode === 'monthly' || mode === 'profit') && (
        <div className="no-print bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Fiscal Year (Shrawan–Ashadh)
            </label>
            <select
              value={fiscalYear}
              onChange={(e) => {
                setFiscalYear(e.target.value);
                setMonthKey('ALL');
              }}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 font-numeric text-xs font-semibold"
            >
              {fyOptions.map((fy) => (
                <option key={fy} value={fy}>
                  FY {fy}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Nepali Month (BS)
            </label>
            <select
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
            >
              <option value="ALL">Full Fiscal Year (12 Months)</option>
              {fyMonths.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {mode === 'monthly' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Bill Register Type
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    ['vat', 'VAT Bills (13%)'],
                    ['pan', 'PAN / Normal'],
                    ['all', 'All Bills'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBillFilter(k)}
                    className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      billFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* --- MODE 1: MONTHLY VAT & PAN REPORT --- */}
      {mode === 'monthly' && (
        <div id="nepal-report-print" className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">Taxable Sales</div>
              <div className="font-numeric text-lg font-bold text-slate-900 mt-0.5">
                {formatNpr(monthlyData.taxable, false)}
              </div>
              <div className="text-[11px] text-slate-500">
                Non-Taxable {formatNpr(monthlyData.nonTaxable, false)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">13% VAT Collected</div>
              <div className="font-numeric text-lg font-bold text-blue-700 mt-0.5">
                {formatNpr(monthlyData.vatCollected, false)}
              </div>
              <div className="text-[11px] text-slate-500">
                Returns VAT -{formatNpr(monthlyData.returnVat, false)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">Net VAT Payable</div>
              <div className="font-numeric text-lg font-bold text-emerald-700 mt-0.5">
                {formatNpr(monthlyData.netVatPayable, false)}
              </div>
              <div className="text-[11px] text-slate-500">
                {monthlyData.periodSales.length} bill(s) · {monthlyData.periodReturns.length} return(s)
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">Net Total Sales</div>
              <div className="font-numeric text-lg font-bold text-slate-900 mt-0.5">
                {formatNpr(monthlyData.netSalesTotal, false)}
              </div>
              <div className="text-[11px] text-slate-500">
                Returns -{formatNpr(monthlyData.returnTotal, false)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3.5 py-3 text-left font-semibold">Miti (BS)</th>
                  <th className="px-3.5 py-3 text-left font-semibold">Bill No.</th>
                  <th className="px-3.5 py-3 text-left font-semibold">Buyer &amp; VAT/PAN</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Taxable</th>
                  <th className="px-3.5 py-3 text-right font-semibold">VAT 13%</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Grand Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyData.periodSales.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No {billFilter.toUpperCase()} bills found for this Nepali period.
                    </td>
                  </tr>
                ) : (
                  monthlyData.periodSales.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setPreviewSale(s)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="px-3.5 py-3 font-numeric whitespace-nowrap">{s.bsDate}</td>
                      <td className="px-3.5 py-3 font-numeric font-semibold text-blue-700 whitespace-nowrap">
                        {s.billNumber}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-medium text-slate-900">
                          {s.customerSnapshot.businessName || s.customerSnapshot.name}
                        </div>
                        {s.customerSnapshot.vatPanNo && (
                          <div className="font-numeric text-[11px] text-slate-500">
                            PAN/VAT: {s.customerSnapshot.vatPanNo}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right font-numeric">
                        {formatNpr(s.taxableAmount, false)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-numeric">
                        {formatNpr(s.vatAmount, false)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-numeric font-bold text-slate-900">
                        {formatNpr(s.grandTotal, false)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MODE 2: PROFIT & WEIGHTED AVERAGE COST REPORT --- */}
      {mode === 'profit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">Net Sales (Excl. VAT)</div>
              <div className="font-numeric text-lg font-bold text-slate-900 mt-0.5">
                {formatNpr(profitData.totalSalesExVat, false)}
              </div>
              <div className="text-[11px] text-slate-500">
                Incl. VAT {formatNpr(profitData.totalSalesInclVat, false)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">COGS (Avg Purchase Cost)</div>
              <div className="font-numeric text-lg font-bold text-slate-700 mt-0.5">
                {formatNpr(profitData.totalCogsAvg, false)}
              </div>
              <div className="text-[11px] text-slate-500">Weighted average costing</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">True Gross Profit</div>
              <div
                className={`font-numeric text-lg font-bold mt-0.5 ${
                  profitData.avgCostProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatNpr(profitData.avgCostProfit, false)}
              </div>
              <div className="text-[11px] font-numeric text-emerald-700 font-semibold">
                {profitData.marginPercent}% average margin
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500">Total Purchases</div>
              <div className="font-numeric text-lg font-bold text-slate-900 mt-0.5">
                {formatNpr(profitData.totalPurchases, false)}
              </div>
              <div className="text-[11px] font-numeric text-slate-500">
                Sales − Buy: {formatNpr(profitData.cashflowDiff, false)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                Product-Wise Profit (Using Weighted Average Purchase Price)
              </h2>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3.5 py-3 text-left font-semibold">Product</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Net Sold</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Current Avg Cost</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Net Sales</th>
                  <th className="px-3.5 py-3 text-right font-semibold">COGS</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profitData.productRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No sales recorded in this Nepali period yet.
                    </td>
                  </tr>
                ) : (
                  profitData.productRows.map((row) => (
                    <tr key={row.productId}>
                      <td className="px-3.5 py-3 font-medium text-slate-900">{row.name}</td>
                      <td className="px-3.5 py-3 text-right font-numeric">{row.qtySold}</td>
                      <td className="px-3.5 py-3 text-right font-numeric">
                        {formatNpr(row.currentAvgCost, false)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-numeric">
                        {formatNpr(row.revenueExVat, false)}
                      </td>
                      <td className="px-3.5 py-3 text-right font-numeric">
                        {formatNpr(row.cogs, false)}
                      </td>
                      <td
                        className={`px-3.5 py-3 text-right font-numeric font-bold ${
                          row.profit >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatNpr(row.profit, false)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MODE 3: DUE REPORT --- */}
      {mode === 'due' && (
        <div id="nepal-report-print" className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Customer Receivables (Due)</h2>
              <span className="font-numeric text-sm font-bold text-red-700">
                Total:{' '}
                {formatNpr(
                  customers.reduce((s, c) => s + Math.max(0, c.currentDue), 0),
                  false
                )}
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3.5 py-3 text-left font-semibold">Customer / Business</th>
                  <th className="px-3.5 py-3 text-left font-semibold">Phone</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Opening Bal</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Credit Limit</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Current Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.filter((c) => c.currentDue !== 0).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No outstanding customer dues.
                    </td>
                  </tr>
                ) : (
                  customers
                    .filter((c) => c.currentDue !== 0)
                    .sort((a, b) => b.currentDue - a.currentDue)
                    .map((c) => (
                      <tr key={c.id}>
                        <td className="px-3.5 py-3">
                          <div className="font-semibold text-slate-900">
                            {c.businessName || c.name}
                          </div>
                          {c.vatPanNo && (
                            <div className="text-[11px] font-numeric text-slate-500">
                              VAT/PAN {c.vatPanNo}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-3 font-numeric">
                          {c.phone || c.businessPhone || '-'}
                        </td>
                        <td className="px-3.5 py-3 text-right font-numeric">
                          {formatNpr(c.openingBalance, false)}
                        </td>
                        <td className="px-3.5 py-3 text-right font-numeric">
                          {formatNpr(c.creditLimit, false)}
                        </td>
                        <td
                          className={`px-3.5 py-3 text-right font-numeric font-bold ${
                            c.creditLimit > 0 && c.currentDue > c.creditLimit
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {formatNpr(c.currentDue, false)}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Supplier Payables</h2>
              <span className="font-numeric text-sm font-bold text-amber-700">
                Total:{' '}
                {formatNpr(
                  suppliers.reduce((s, x) => s + Math.max(0, x.balancePayable), 0),
                  false
                )}
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-3.5 py-3 text-left font-semibold">Supplier</th>
                  <th className="px-3.5 py-3 text-left font-semibold">Phone</th>
                  <th className="px-3.5 py-3 text-right font-semibold">Balance Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.filter((s) => s.balancePayable > 0).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                      No pending supplier payables.
                    </td>
                  </tr>
                ) : (
                  suppliers
                    .filter((s) => s.balancePayable > 0)
                    .map((sup) => (
                      <tr key={sup.id}>
                        <td className="px-3.5 py-3 font-semibold text-slate-900">{sup.name}</td>
                        <td className="px-3.5 py-3 font-numeric">{sup.phone || '-'}</td>
                        <td className="px-3.5 py-3 text-right font-numeric font-bold text-amber-700">
                          {formatNpr(sup.balancePayable, false)}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- MODE 4: SALES BILLS ARCHIVE --- */}
      {mode === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by bill number, customer name, or BS date..."
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
              {(
                [
                  ['all', 'All'],
                  ['vat', 'VAT'],
                  ['pan', 'PAN'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setBillFilter(k)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                    billFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
            {historySales.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No bills found.</div>
            ) : (
              historySales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPreviewSale(s)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      <span className="font-numeric text-blue-700">{s.billNumber}</span> ·{' '}
                      {s.customerSnapshot.businessName || s.customerSnapshot.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-numeric">{formatBsShort(s.bsDate)}</span> ·{' '}
                      {s.billType === 'vat' ? 'VAT 13%' : 'PAN'} · {s.paymentMode.toUpperCase()}
                      {s.status !== 'completed' ? ` · ${s.status.replace('_', ' ')}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-numeric text-sm font-bold text-slate-900">
                      {formatNpr(s.grandTotal, false)}
                    </div>
                    <div className="text-[11px] text-blue-700 font-medium">View / WhatsApp</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {previewSale && store && (
        <NepalInvoiceModal
          sale={previewSale}
          store={store}
          onClose={() => setPreviewSale(null)}
        />
      )}
    </div>
  );
};
