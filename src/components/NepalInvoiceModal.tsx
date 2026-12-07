import React, { useState } from 'react';
import { MessageCircle, Printer, X } from 'lucide-react';
import { Sale, StoreProfile } from '../types/store';
import { buildWhatsAppUrl, formatNpr, numberToNepaliWords } from '../utils/formatters';
import { formatBsReadable } from '../utils/nepaliDate';

interface NepalInvoiceModalProps {
  sale: Sale;
  store: StoreProfile;
  onClose: () => void;
}

export const NepalInvoiceModal: React.FC<NepalInvoiceModalProps> = ({
  sale,
  store,
  onClose,
}) => {
  const defaultPhone =
    sale.customerSnapshot.phone || sale.customerSnapshot.businessPhone || '';
  const [waPhone, setWaPhone] = useState(defaultPhone);

  const isVatBill = sale.billType === 'vat';
  const buyerTitle =
    sale.customerSnapshot.customerType === 'business' && sale.customerSnapshot.businessName
      ? sale.customerSnapshot.businessName
      : sale.customerSnapshot.name;
  const buyerAddress =
    sale.customerSnapshot.businessAddress || sale.customerSnapshot.address || '-';
  const buyerPhone =
    sale.customerSnapshot.businessPhone || sale.customerSnapshot.phone || '-';

  const handleSendWhatsApp = () => {
    const lines = [
      `*${store.companyName.toUpperCase()}*`,
      store.address ? store.address : '',
      store.phone ? `Phone: ${store.phone}` : '',
      store.vatPanNo ? `${isVatBill ? 'VAT No' : 'PAN No'}: ${store.vatPanNo}` : '',
      `------------------------------`,
      `*${isVatBill ? 'TAX INVOICE (VAT BILL)' : 'PAN BILL / INVOICE'}*`,
      `Bill No: ${sale.billNumber}`,
      `Date (BS): ${sale.bsDate} (${formatBsReadable(sale.bsDate)})`,
      `Fiscal Year: ${sale.fiscalYear}`,
      `Customer: ${buyerTitle}`,
      sale.customerSnapshot.vatPanNo ? `Buyer VAT/PAN: ${sale.customerSnapshot.vatPanNo}` : '',
      `------------------------------`,
      ...sale.items.map((it, idx) => {
        const snPart =
          it.serialNumbers && it.serialNumbers.length > 0
            ? ` [S/N: ${it.serialNumbers.join(', ')}]`
            : '';
        return `${idx + 1}. ${it.name}${snPart}\n   ${it.qty} x ${formatNpr(it.unitPrice, false)} = ${formatNpr(it.lineTotal)}`;
      }),
      `------------------------------`,
      `Sub-Total: ${formatNpr(sale.subtotal)}`,
      sale.discount > 0 ? `Discount: -${formatNpr(sale.discount)}` : '',
      isVatBill && sale.nonTaxableAmount > 0
        ? `Non-Taxable Amt: ${formatNpr(sale.nonTaxableAmount)}`
        : '',
      isVatBill ? `Taxable Amt: ${formatNpr(sale.taxableAmount)}` : '',
      isVatBill ? `VAT (${sale.vatRate}%): ${formatNpr(sale.vatAmount)}` : '',
      `*GRAND TOTAL: ${formatNpr(sale.grandTotal)}*`,
      `In Words: ${numberToNepaliWords(sale.grandTotal)}`,
      `Paid: ${formatNpr(sale.paidAmount)} (${sale.paymentMode.toUpperCase()})`,
      sale.creditDue > 0 ? `Credit Due: ${formatNpr(sale.creditDue)}` : '',
      `------------------------------`,
      `Thank you for shopping with us!`,
    ].filter(Boolean);

    const url = buildWhatsAppUrl(waPhone, lines.join('\n'));
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 overflow-y-auto">
      <div className="w-full h-[100dvh] sm:h-auto sm:max-w-3xl sm:max-h-[94vh] bg-white rounded-none sm:rounded-2xl sm:border sm:border-slate-200 overflow-hidden sm:my-auto flex flex-col">
        {/* Top Action Bar (Hidden on Print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              {isVatBill ? 'Nepal VAT Tax Invoice' : 'Nepal PAN Bill'}
            </span>
            <span className="font-numeric text-xs text-slate-500">· {sale.billNumber}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="WhatsApp 98XXXXXXXX"
              className="h-9 w-36 rounded-lg border border-slate-300 bg-white px-2.5 font-numeric text-xs focus:border-blue-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Bill
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Nepal PAN / VAT Bill Body */}
        <div className="overflow-y-auto p-4 sm:p-8 bg-white">
          <div
            id="nepal-invoice-print"
            className="border border-slate-900 p-5 sm:p-7 text-slate-900 space-y-5 bg-white"
          >
            {/* Seller Company Header */}
            <div className="text-center border-b border-slate-900 pb-4 space-y-1">
              <div className="text-xs font-bold tracking-widest uppercase text-slate-700">
                {isVatBill ? 'TAX INVOICE' : 'PAN BILL / INVOICE'}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                {store.companyName}
              </h2>
              {store.address && <p className="text-xs text-slate-700">{store.address}</p>}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 text-xs text-slate-800 pt-0.5">
                {store.phone && (
                  <span>
                    Phone: <strong className="font-numeric">{store.phone}</strong>
                  </span>
                )}
                {store.vatPanNo && (
                  <span>
                    {isVatBill ? 'VAT No.' : 'PAN No.'}:{' '}
                    <strong className="font-numeric">{store.vatPanNo}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Buyer & Invoice Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-b border-slate-300 pb-4">
              <div className="space-y-1">
                <div>
                  <span className="text-slate-500">Buyer&apos;s Name: </span>
                  <strong className="text-slate-900">{buyerTitle}</strong>
                </div>
                {sale.customerSnapshot.customerType === 'business' &&
                  sale.customerSnapshot.businessName && (
                    <div>
                      <span className="text-slate-500">Contact Person: </span>
                      <span>{sale.customerSnapshot.name}</span>
                    </div>
                  )}
                <div>
                  <span className="text-slate-500">Address: </span>
                  <span>{buyerAddress}</span>
                </div>
                <div>
                  <span className="text-slate-500">Phone: </span>
                  <span className="font-numeric">{buyerPhone}</span>
                </div>
                <div>
                  <span className="text-slate-500">Buyer VAT/PAN No.: </span>
                  <strong className="font-numeric">
                    {sale.customerSnapshot.vatPanNo || 'N/A'}
                  </strong>
                </div>
              </div>

              <div className="space-y-1 sm:text-right">
                <div>
                  <span className="text-slate-500">Invoice No.: </span>
                  <strong className="font-numeric text-slate-900">{sale.billNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Miti (BS): </span>
                  <strong className="font-numeric">{sale.bsDate}</strong>{' '}
                  <span className="text-slate-600">({formatBsReadable(sale.bsDate)})</span>
                </div>
                <div>
                  <span className="text-slate-500">Fiscal Year: </span>
                  <strong className="font-numeric">{sale.fiscalYear}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Payment Mode: </span>
                  <strong className="uppercase">{sale.paymentMode}</strong>
                  {sale.payments.online > 0 && sale.payments.onlineMethod
                    ? ` (${sale.payments.onlineMethod})`
                    : ''}
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-400 px-2.5 py-2 text-center w-10">S.N.</th>
                    <th className="border border-slate-400 px-2.5 py-2 text-left">Particulars</th>
                    <th className="border border-slate-400 px-2.5 py-2 text-right w-16">Qty</th>
                    <th className="border border-slate-400 px-2.5 py-2 text-right w-28">
                      Rate (Rs.)
                    </th>
                    <th className="border border-slate-400 px-2.5 py-2 text-right w-32">
                      Amount (Rs.)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sale.items.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="border border-slate-300 px-2.5 py-2 text-center font-numeric">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2">
                        <div className="font-medium text-slate-900">
                          {item.name}
                          {isVatBill && !item.hasVat && (
                            <span className="text-[10px] text-slate-500 ml-1.5">(VAT Exempt)</span>
                          )}
                        </div>
                        {item.serialNumbers && item.serialNumbers.length > 0 && (
                          <div className="font-numeric text-[10px] text-slate-600 mt-0.5">
                            IMEI/S.N.: {item.serialNumbers.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-numeric">
                        {item.qty}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-numeric">
                        {formatNpr(item.unitPrice).replace('Rs. ', '')}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 text-right font-numeric font-medium">
                        {formatNpr(item.lineTotal).replace('Rs. ', '')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals & Amount in Words */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-1">
              <div className="sm:col-span-7 space-y-2 text-xs">
                <div className="border border-slate-300 p-3 bg-slate-50/70">
                  <div className="text-[11px] text-slate-500">In Words:</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {numberToNepaliWords(sale.grandTotal)}
                  </div>
                </div>
                <div className="text-[11px] text-slate-600 space-y-0.5">
                  <div>
                    Payment Breakdown:{' '}
                    {sale.payments.cash > 0 && `Cash ${formatNpr(sale.payments.cash)} `}
                    {sale.payments.online > 0 &&
                      `Online (${sale.payments.onlineMethod || 'Digital'}) ${formatNpr(
                        sale.payments.online
                      )} `}
                    {sale.payments.credit > 0 && `Credit ${formatNpr(sale.payments.credit)}`}
                  </div>
                  {sale.notes && <div>Remarks: {sale.notes}</div>}
                </div>
              </div>

              <div className="sm:col-span-5 text-xs space-y-1.5">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-600">Sub-Total</span>
                  <span className="font-numeric font-medium">{formatNpr(sale.subtotal)}</span>
                </div>
                {sale.discount > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-600">Discount</span>
                    <span className="font-numeric font-medium">-{formatNpr(sale.discount)}</span>
                  </div>
                )}
                {isVatBill && sale.nonTaxableAmount > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-600">Non-Taxable Amount</span>
                    <span className="font-numeric">{formatNpr(sale.nonTaxableAmount)}</span>
                  </div>
                )}
                {isVatBill && (
                  <>
                    <div className="flex justify-between py-1 border-b border-slate-200">
                      <span className="text-slate-600">Taxable Amount</span>
                      <span className="font-numeric">{formatNpr(sale.taxableAmount)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200">
                      <span className="text-slate-600">VAT ({sale.vatRate}%)</span>
                      <span className="font-numeric font-medium">{formatNpr(sale.vatAmount)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between py-2 border-b-2 border-slate-900 text-sm font-extrabold text-slate-900">
                  <span>{isVatBill ? 'Grand Total' : 'Net Total'}</span>
                  <span className="font-numeric">{formatNpr(sale.grandTotal)}</span>
                </div>
                <div className="flex justify-between pt-1 text-[11px] text-slate-600">
                  <span>Paid Amount</span>
                  <span className="font-numeric font-semibold text-emerald-800">
                    {formatNpr(sale.paidAmount)}
                  </span>
                </div>
                {sale.creditDue > 0 && (
                  <div className="flex justify-between text-[11px] text-red-700 font-semibold">
                    <span>Balance Due (Credit)</span>
                    <span className="font-numeric">{formatNpr(sale.creditDue)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Official Nepal Signatures */}
            <div className="grid grid-cols-2 gap-8 pt-10 text-xs text-slate-700">
              <div>
                <div className="border-t border-slate-500 pt-1.5 w-44">
                  Receiver&apos;s Signature
                </div>
              </div>
              <div className="text-right">
                <div className="border-t border-slate-500 pt-1.5 w-48 ml-auto">
                  For {store.companyName}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
