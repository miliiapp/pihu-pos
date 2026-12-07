import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CreditCard,
  FileText,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { MoreSubView, PrimaryTab, Sale } from '../types/store';
import { formatNpr, round2 } from '../utils/formatters';
import { formatBsReadable, todayBsString } from '../utils/nepaliDate';
import { NepaliDatePicker } from './NepaliDatePicker';
import { NepalInvoiceModal } from './NepalInvoiceModal';

interface DashboardViewProps {
  onNavigate: (tab: PrimaryTab, moreSub?: MoreSubView) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { store, storageMode, sales, salesReturns, purchases, products, customers, suppliers } =
    useStore();
  const [selectedBsDate, setSelectedBsDate] = useState(todayBsString());
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);

  const activeFy = store.currentFiscalYear;

  // Daily Sales Report for selected BS Date
  const daily = useMemo(() => {
    const daySales = sales.filter((s) => s.bsDate === selectedBsDate);
    const dayReturns = salesReturns.filter((r) => r.bsDate === selectedBsDate);

    let grossSales = 0;
    let cashSales = 0;
    let onlineSales = 0;
    let creditSales = 0;
    let vatBillsCount = 0;
    let panBillsCount = 0;
    let vatCollected = 0;
    let salesProfit = 0;
    let salesExVat = 0;

    daySales.forEach((s) => {
      grossSales += s.grandTotal;
      salesExVat += s.taxableAmount + s.nonTaxableAmount;
      cashSales += s.payments?.cash || 0;
      onlineSales += s.payments?.online || 0;
      creditSales += s.payments?.credit || 0;
      vatCollected += s.vatAmount || 0;
      salesProfit += s.grossProfit || 0;
      if (s.billType === 'vat') vatBillsCount += 1;
      else panBillsCount += 1;
    });

    let returnTotal = 0;
    let returnExVat = 0;
    let returnProfitReversed = 0;
    dayReturns.forEach((r) => {
      returnTotal += r.totalRefund;
      returnExVat += r.subtotal;
      returnProfitReversed += r.subtotal - r.costReversed;
    });

    const totalMix = Math.max(1, cashSales + onlineSales + creditSales);
    const netProfit = round2(salesProfit - returnProfitReversed);
    const netRevenueExVat = Math.max(0, salesExVat - returnExVat);
    const dailyMarginPct =
      netRevenueExVat > 0 ? round2((netProfit / netRevenueExVat) * 100) : 0;

    return {
      daySales,
      dayReturns,
      grossSales: round2(grossSales),
      returnTotal: round2(returnTotal),
      netSales: round2(grossSales - returnTotal),
      cashSales: round2(cashSales),
      onlineSales: round2(onlineSales),
      creditSales: round2(creditSales),
      cashPct: grossSales > 0 ? Math.round((cashSales / totalMix) * 100) : 0,
      onlinePct: grossSales > 0 ? Math.round((onlineSales / totalMix) * 100) : 0,
      creditPct: grossSales > 0 ? Math.round((creditSales / totalMix) * 100) : 0,
      vatBillsCount,
      panBillsCount,
      vatCollected: round2(vatCollected),
      netProfit,
      dailyMarginPct,
    };
  }, [sales, salesReturns, selectedBsDate]);

  // Fiscal Year Overview (Purchases vs Sales & Avg-Cost Profit)
  const fyStats = useMemo(() => {
    const fySales = sales.filter((s) => !activeFy || s.fiscalYear === activeFy);
    const fyReturns = salesReturns.filter((r) => !activeFy || r.fiscalYear === activeFy);
    const fyPurchases = purchases.filter((p) => !activeFy || p.fiscalYear === activeFy);

    const salesRevenueExVat = fySales.reduce(
      (sum, s) => sum + (s.taxableAmount + s.nonTaxableAmount),
      0
    );
    const returnsExVat = fyReturns.reduce((sum, r) => sum + r.subtotal, 0);
    const totalSalesInclVat =
      fySales.reduce((sum, s) => sum + s.grandTotal, 0) -
      fyReturns.reduce((sum, r) => sum + r.totalRefund, 0);

    const cogs =
      fySales.reduce((sum, s) => sum + s.totalCost, 0) -
      fyReturns.reduce((sum, r) => sum + r.costReversed, 0);

    const avgCostProfit = round2(salesRevenueExVat - returnsExVat - cogs);
    const totalPurchases = round2(fyPurchases.reduce((sum, p) => sum + p.grandTotal, 0));

    return {
      totalSalesInclVat: round2(totalSalesInclVat),
      totalPurchases,
      avgCostProfit,
      marginPct:
        salesRevenueExVat - returnsExVat > 0
          ? round2((avgCostProfit / (salesRevenueExVat - returnsExVat)) * 100)
          : 0,
    };
  }, [sales, salesReturns, purchases, activeFy]);

  // Due & Low Stock Summaries
  const dueCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.currentDue > 0)
        .sort((a, b) => b.currentDue - a.currentDue),
    [customers]
  );

  const totalCustomerDue = useMemo(
    () => round2(dueCustomers.reduce((sum, c) => sum + c.currentDue, 0)),
    [dueCustomers]
  );

  const totalSupplierPayable = useMemo(
    () => round2(suppliers.reduce((sum, s) => sum + Math.max(0, s.balancePayable), 0)),
    [suppliers]
  );

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.stockQty <= p.lowStockThreshold)
        .sort((a, b) => a.stockQty - b.stockQty),
    [products]
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Focal Store Financial Summary Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#132552] to-slate-900 text-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-blue-200/90 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold text-white">{store.companyName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-numeric">FY {activeFy}</span>
            <span aria-hidden="true">·</span>
            <span>{storageMode === 'cloud' ? 'Cloud Sync' : 'Offline Ready'}</span>
          </div>
          <div className="bg-white text-slate-900 rounded-2xl px-2.5 py-2 self-start sm:self-auto shrink-0">
            <NepaliDatePicker value={selectedBsDate} onChange={setSelectedBsDate} compact />
          </div>
        </div>

        {/* High-Clarity Primary Daily Numbers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-1 border-t border-white/10">
          <div className="space-y-1">
            <div className="text-xs font-medium text-blue-200/85">
              Net Sales · {formatBsReadable(selectedBsDate)}
            </div>
            <div className="font-numeric text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
              {formatNpr(daily.netSales, false)}
            </div>
            <div className="text-xs text-blue-100/80 font-numeric">
              {daily.daySales.length} bill{daily.daySales.length === 1 ? '' : 's'} ({daily.vatBillsCount} VAT · {daily.panBillsCount} PAN) · VAT {formatNpr(daily.vatCollected, false)}
            </div>
          </div>

          <div className="sm:border-l sm:border-white/10 sm:pl-6 space-y-1">
            <div className="text-xs font-medium text-blue-200/85">
              Net Profit (Weighted Avg Cost)
            </div>
            <div
              className={`font-numeric text-3xl sm:text-4xl font-extrabold tracking-tight ${
                daily.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {formatNpr(daily.netProfit, false)}
            </div>
            <div className="text-xs text-emerald-200/85 font-numeric">
              {daily.dailyMarginPct}% avg margin
              {daily.returnTotal > 0 ? ` · Returns -${formatNpr(daily.returnTotal, false)}` : ''}
            </div>
          </div>
        </div>

        {/* Quick Counter Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 text-xs sm:text-sm font-semibold text-white transition-colors active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            Open POS Billing
          </button>
          <button
            type="button"
            onClick={() => onNavigate('more', 'purchases')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Truck className="w-3.5 h-3.5" />
            Stock Purchase
          </button>
          <button
            type="button"
            onClick={() => onNavigate('more', 'sales-return')}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sales Return
          </button>
        </div>
      </section>

      {/* Clear 3-Column Daily Payment Collection Strip */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Payment Collection ({selectedBsDate} BS)
          </h2>
          <span className="font-numeric text-xs font-semibold text-slate-600">
            Total {formatNpr(daily.grossSales, false)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3 sm:p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
              <span className="inline-flex items-center gap-1">
                <Banknote className="w-3.5 h-3.5" /> Cash
              </span>
              <span className="font-numeric">{daily.cashPct}%</span>
            </div>
            <div className="font-numeric text-base sm:text-xl font-extrabold text-emerald-950 truncate">
              {formatNpr(daily.cashSales, false)}
            </div>
          </div>

          <div className="rounded-xl bg-blue-50/70 border border-blue-200/70 p-3 sm:p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-800">
              <span className="inline-flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5" /> Online
              </span>
              <span className="font-numeric">{daily.onlinePct}%</span>
            </div>
            <div className="font-numeric text-base sm:text-xl font-extrabold text-blue-950 truncate">
              {formatNpr(daily.onlineSales, false)}
            </div>
          </div>

          <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 p-3 sm:p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
              <span className="inline-flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" /> Credit
              </span>
              <span className="font-numeric">{daily.creditPct}%</span>
            </div>
            <div className="font-numeric text-base sm:text-xl font-extrabold text-amber-950 truncate">
              {formatNpr(daily.creditSales, false)}
            </div>
          </div>
        </div>

        {daily.grossSales > 0 && (
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {daily.cashPct > 0 && (
              <div
                style={{ width: `${daily.cashPct}%` }}
                className="bg-emerald-600 h-full"
                title={`Cash ${daily.cashPct}%`}
              />
            )}
            {daily.onlinePct > 0 && (
              <div
                style={{ width: `${daily.onlinePct}%` }}
                className="bg-blue-600 h-full"
                title={`Online ${daily.onlinePct}%`}
              />
            )}
            {daily.creditPct > 0 && (
              <div
                style={{ width: `${daily.creditPct}%` }}
                className="bg-amber-500 h-full"
                title={`Credit ${daily.creditPct}%`}
              />
            )}
          </div>
        )}
      </section>

      {/* 4 High-Contrast Business KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('more', 'due-report')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-1.5 hover:border-red-300 transition-colors"
        >
          <div className="text-xs font-semibold text-slate-500">Customer Due</div>
          <div className="font-numeric text-xl sm:text-2xl font-extrabold text-red-700 tracking-tight">
            {formatNpr(totalCustomerDue, false)}
          </div>
          <div className="text-xs text-slate-500">
            {dueCustomers.length} account{dueCustomers.length === 1 ? '' : 's'} pending
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('more', 'purchases')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-1.5 hover:border-amber-300 transition-colors"
        >
          <div className="text-xs font-semibold text-slate-500">Supplier Payable</div>
          <div className="font-numeric text-xl sm:text-2xl font-extrabold text-amber-700 tracking-tight">
            {formatNpr(totalSupplierPayable, false)}
          </div>
          <div className="text-xs text-slate-500">
            {suppliers.filter((s) => s.balancePayable > 0).length} supplier balance
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('more', 'profit-report')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-1.5 hover:border-emerald-300 transition-colors"
        >
          <div className="text-xs font-semibold text-slate-500">FY {activeFy} Profit</div>
          <div className="font-numeric text-xl sm:text-2xl font-extrabold text-emerald-700 tracking-tight">
            {formatNpr(fyStats.avgCostProfit, false)}
          </div>
          <div className="text-xs font-numeric text-slate-500">
            {fyStats.marginPct}% average margin
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('more', 'monthly-reports')}
          className="text-left bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-1.5 hover:border-blue-300 transition-colors"
        >
          <div className="text-xs font-semibold text-slate-500">FY {activeFy} Sales</div>
          <div className="font-numeric text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {formatNpr(fyStats.totalSalesInclVat, false)}
          </div>
          <div className="text-xs font-numeric text-slate-500">
            Buy {formatNpr(fyStats.totalPurchases, false)}
          </div>
        </button>
      </div>

      {/* Main Split Grid: Daily Bills + Due & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Daily Sales Bills List */}
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daily Bills ({selectedBsDate} BS)
              </h2>
              <p className="text-xs text-slate-500">
                Tap any bill to print or send on WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('more', 'sales-history')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              All Bills →
            </button>
          </div>

          {daily.daySales.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm text-slate-500">
                No sales bills recorded on <span className="font-numeric">{selectedBsDate}</span> BS.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Open POS to create a PAN or VAT bill →
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {daily.daySales.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPreviewSale(s)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/90 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {s.customerSnapshot.businessName || s.customerSnapshot.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-numeric font-semibold text-blue-700">
                        {s.billNumber}
                      </span>{' '}
                      · {s.billType === 'vat' ? 'VAT 13%' : 'PAN'} · {s.paymentMode.toUpperCase()} ·{' '}
                      {s.items.reduce((acc, it) => acc + it.qty, 0)} item(s)
                      {s.status !== 'completed' ? ` · ${s.status.replace('_', ' ')}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-numeric text-base font-extrabold text-slate-900">
                      {formatNpr(s.grandTotal, false)}
                    </div>
                    <div className="font-numeric text-xs text-emerald-700 font-semibold">
                      +{formatNpr(s.grossProfit, false)} profit
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Due Report + Low Stock Alerts */}
        <div className="lg:col-span-5 space-y-5">
          {/* Customer Due Report */}
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500" />
                Top Due Accounts
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('more', 'due-report')}
                className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                Full Report <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {dueCustomers.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                All customer accounts are settled with zero due.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dueCustomers.slice(0, 5).map((c) => {
                  const over = c.creditLimit > 0 && c.currentDue > c.creditLimit;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onNavigate('customers')}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {c.businessName || c.name}
                        </div>
                        <div className="text-xs text-slate-500 font-numeric">
                          Limit {formatNpr(c.creditLimit, false)}
                          {over ? ' · Over Limit' : ''}
                        </div>
                      </div>
                      <div
                        className={`font-numeric text-sm font-extrabold whitespace-nowrap ${
                          over ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {formatNpr(c.currentDue, false)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Low Stock Alerts */}
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Low Stock Alerts ({lowStockProducts.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                Inventory <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {lowStockProducts.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                All products are comfortably above their low stock thresholds.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {lowStockProducts.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.category} · Alert at ≤{p.lowStockThreshold}
                      </div>
                    </div>
                    <div
                      className={`font-numeric text-sm font-extrabold whitespace-nowrap ${
                        p.stockQty <= 0 ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {p.stockQty} left
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Links to Monthly VAT/PAN & Profit */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('more', 'monthly-reports')}
              className="bg-white border border-slate-200/90 rounded-2xl p-4 text-left hover:border-blue-300 transition-colors space-y-1"
            >
              <FileText className="w-4 h-4 text-blue-700" />
              <div className="text-xs font-bold text-slate-900">Monthly VAT / PAN</div>
              <div className="text-[11px] text-slate-500">Shrawan–Ashadh registers</div>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('more', 'profit-report')}
              className="bg-white border border-slate-200/90 rounded-2xl p-4 text-left hover:border-blue-300 transition-colors space-y-1"
            >
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <div className="text-xs font-bold text-slate-900">Avg Cost Profit</div>
              <div className="text-[11px] text-slate-500">Purchase vs. Sales report</div>
            </button>
          </div>
        </div>
      </div>

      {previewSale && (
        <NepalInvoiceModal
          sale={previewSale}
          store={store}
          onClose={() => setPreviewSale(null)}
        />
      )}
    </div>
  );
};
