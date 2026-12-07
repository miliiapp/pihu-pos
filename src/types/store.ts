import { Timestamp } from 'firebase/firestore';

export type PrimaryTab = 'dashboard' | 'customers' | 'pos' | 'inventory' | 'more';

export type MoreSubView =
  | 'menu'
  | 'purchases'
  | 'sales-history'
  | 'sales-return'
  | 'monthly-reports'
  | 'profit-report'
  | 'due-report'
  | 'company-setup'
  | 'authorized-users'
  | 'backup-drive';

export const PRODUCT_CATEGORIES = [
  'Mobiles',
  'Laptops',
  'TV & Audio',
  'Home Appliances',
  'Accessories',
  'Cables & Power',
  'Networking',
  'Components',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number] | string;

export interface StoreProfile {
  id: string;
  companyName: string;
  address: string;
  phone: string;
  vatPanNo: string;
  currentFiscalYear: string; // e.g., "2083/84"
  vatRate: number; // default 13
  vatBillSeq: number;
  panBillSeq: number;
  returnSeq: number;
  ownerUid: string;
  ownerEmail: string;
  staffEmails: string[]; // max 5 emails for 2-3 phones
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  imageUrl: string; // compressed data URL or empty string
  purchasePrice: number; // latest purchase price
  avgPurchasePrice: number; // weighted average purchase price
  sellingPrice: number;
  stockQty: number;
  lowStockThreshold: number;
  hasVat: boolean;
  trackSerial: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SerialUnit {
  id: string;
  productId: string;
  productName: string;
  serialNumber: string; // IMEI or S/N
  status: 'in_stock' | 'sold' | 'returned';
  purchaseId?: string;
  saleId?: string;
  billNumber?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  customerType: 'individual' | 'business';
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  vatPanNo: string;
  needsVatBill: boolean;
  creditLimit: number;
  openingBalance: number;
  currentDue: number; // openingBalance + credit sales - payments - credit returns
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SaleItem {
  productId: string;
  name: string;
  category: string;
  qty: number;
  unitPrice: number; // editable selling price in POS
  originalPrice: number; // catalog price
  costAtSale: number; // weighted avg purchase price at sale time
  hasVat: boolean;
  lineTotal: number;
  serialNumbers: string[];
}

export interface SalePayments {
  cash: number;
  online: number;
  onlineMethod: string; // e.g., "eSewa", "Khalti", "Fonepay", "Bank"
  onlineRef: string;
  credit: number;
}

export interface CustomerSnapshot {
  name: string;
  phone: string;
  address: string;
  customerType: 'individual' | 'business';
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  vatPanNo: string;
}

export interface Sale {
  id: string;
  billNumber: string; // e.g. "VAT-83/84-0001" or "PAN-83/84-0001"
  billType: 'vat' | 'pan';
  fiscalYear: string;
  bsDate: string; // "YYYY-MM-DD"
  bsYear: number;
  bsMonth: number; // 1..12
  customerId: string; // '' for walk-in
  customerSnapshot: CustomerSnapshot;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  taxableAmount: number;
  nonTaxableAmount: number;
  vatRate: number;
  vatAmount: number;
  grandTotal: number;
  totalCost: number; // sum of qty * costAtSale
  grossProfit: number; // (taxableAmount + nonTaxableAmount) - totalCost
  paymentMode: 'cash' | 'online' | 'credit' | 'multiple';
  payments: SalePayments;
  paidAmount: number;
  creditDue: number;
  returnedQtyMap: Record<string, number>; // productId -> total returned qty
  status: 'completed' | 'partial_return' | 'full_return';
  notes: string;
  createdByEmail: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReturnItem {
  productId: string;
  name: string;
  returnQty: number;
  unitPrice: number;
  costAtSale: number;
  hasVat: boolean;
  lineSubtotal: number;
}

export interface SalesReturn {
  id: string;
  returnNumber: string; // e.g. "SR-83/84-0001"
  originalSaleId: string;
  originalBillNumber: string;
  originalBillType: 'vat' | 'pan';
  fiscalYear: string;
  bsDate: string;
  bsYear: number;
  bsMonth: number;
  customerId: string;
  customerName: string;
  items: ReturnItem[];
  subtotal: number;
  vatReversed: number;
  totalRefund: number;
  costReversed: number;
  refundMode: 'credit_adjust' | 'cash' | 'online';
  reason: string;
  createdByEmail: string;
  createdAt?: Timestamp;
}

export interface PurchaseItem {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  landedUnitCost: number; // after pro-rating discount/shipping/extra charges
  lineTotal: number;
  serialNumbers: string[];
}

export interface Purchase {
  id: string;
  partyName: string;
  supplierId: string;
  partyBillNo: string;
  fiscalYear: string;
  bsDate: string;
  bsYear: number;
  bsMonth: number;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  shippingCharge: number;
  extraCharges: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  notes: string;
  createdByEmail: string;
  createdAt?: Timestamp;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  vatPanNo: string;
  balancePayable: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  fiscalYear: string;
  bsDate: string;
  bsYear: number;
  bsMonth: number;
  amount: number;
  method: 'cash' | 'online' | 'bank';
  reference: string;
  note: string;
  createdByEmail: string;
  createdAt?: Timestamp;
}
