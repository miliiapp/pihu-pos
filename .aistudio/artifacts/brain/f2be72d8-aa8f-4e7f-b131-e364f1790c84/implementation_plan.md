# VoltDesk Nepal — Offline-First Electronics POS, VAT/PAN Billing & Inventory PWA

An installable Android-ready Progressive Web App built specifically for electronics stores in **Nepal**—running completely on the **Nepali Bikram Sambat (BS) calendar** with a **Shrawan 1 Fiscal Year**, Nepal-compliant **VAT (13%) & PAN Tax Invoices**, weighted-average purchase costing and profit tracking, sales returns by bill number, customer credit limits & opening balances, real-time sync across 2–3 phones via Firebase Firestore (with offline mode), and Google Drive backups.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The plan has been updated for **Nepal retail & IRD billing compliance** while keeping your confirmed offline-first multi-phone sync, Google Drive backup, WhatsApp sharing, and crisp light-mode counter design. Approve to begin building.

- **Confirmed — Nepal Calendar & Fiscal Year**: 100% **Bikram Sambat (BS / Miti)** dates across every screen, picker, invoice, and report, with Nepal Fiscal Years starting on **Shrawan 1** (e.g., `FY 2082/83`, `FY 2083/84`) and currency in **NPR (`Rs.`)**.
- **Confirmed — Nepal PAN Bill & VAT Bill (13%)**: Toggle per product (`Has VAT` yes/no), default per customer (`Needs VAT Bill` yes/no), and selectable per sale (`Normal / PAN Bill` vs. `VAT Bill`) with compliant Nepal invoice print templates, amount-in-words, and monthly VAT/PAN registers.
- **Confirmed — Navigation Structure**: Fixed bottom bar on mobile (and matching sidebar on counter desktop) with **`Dashboard` | `Customers` | `POS` | `Inventory` | `More`**, where **`More`** houses Purchases, Sales History, Sales Return, Monthly VAT/PAN Reports, Profit Analytics, Due Report, Company Setup, and Google Drive Backup.
- **Confirmed — Multi-Phone Sync & Backup**: Firebase Firestore real-time sync across 2–3 Android phones with IndexedDB offline persistence, plus one-tap Google Drive backup/restore and local JSON/CSV export.
- **Setup Gate on Build**: When you click **Proceed**, two one-time setup cards will appear for confirmation: (1) **Firebase** (Firestore database + Google Sign-In) and (2) **Google Drive** (least-privilege app-managed backup file access).

---

## 1. Overview & Core Concept

- **What It Does**: **VoltDesk Nepal** is a complete retail electronics management and billing system tailored for Nepali shops. It manages product catalogs with images, live margin calculation (`Rs.` and `%`), VAT applicability, and low-stock alerts; logs supplier purchases with discounts, shipping, and extra landed charges while automatically recalculating **weighted-average purchase cost** for accurate profit reporting; runs a fast category-tabbed POS with inline price overrides, split payments (Cash / Online / Credit), printable Nepal VAT & PAN invoices, and direct WhatsApp sharing; processes bill-number-based Sales Returns; and compiles Nepali month-wise VAT & PAN reports.
- **Target Audience / Persona**: Electronics store owners and 1–2 counter staff in Nepal operating across 2–3 Android smartphones (plus an optional counter PC/tablet) who need offline resilience, instant multi-phone sync, and clean Nepali BS accounting records.
- **Key Value**: Replaces manual VAT/PAN bill books, separate stock notebooks, and credit registers with one synchronized, offline-capable mobile app aligned to Nepal's Shrawan 1 fiscal calendar.

---

## 2. User Experience & Visual Design

### Navigation Architecture

- **Primary 5-Tab Bottom Bar (Mobile) & Left Sidebar (Desktop)**:
  1. **`Dashboard`**: Today's Nepali Date (BS) & Fiscal Year overview, **Daily Sales Report** (Cash, Online, Credit, Returns, Net Sales, Average-Cost Profit), **Due Report** (Customer Receivables & Supplier Payables), and **Low Stock Alerts**.
  2. **`Customers`**: Customer directory (`Individual` or `Business`), Business Name/Address/Phone/VAT No., `Needs VAT Bill` preference, **Credit Limit**, **Opening Balance**, live running Due Balance, payment recording, and WhatsApp due reminders.
  3. **`POS`**: Category-tabbed visual product browser (`All`, `Mobiles`, `Laptops`, `TV & Audio`, `Appliances`, `Accessories`, etc.) with product thumbnails, quick search, live cart with **inline selling price editing**, optional IMEI/serial picker, **Normal/PAN Bill vs. VAT Bill (13%)** toggle, customer picker with credit-limit check, **Cash / Online (eSewa, Khalti, Fonepay, Bank) / Credit / Multiple Split Payment**, instant Nepal invoice print, and direct **Send to Customer WhatsApp**.
  4. **`Inventory`**: Product list & add/edit sheet with **Name**, **Image**, **Category**, **Purchase Price (Weighted Avg)**, **Selling Price**, auto-calculated **Margin (`Rs.` & `%`)**, **Stock Qty**, **Has VAT (13%) toggle**, **Low Stock Alert threshold**, and optional **IMEI/Serial tracking**.
  5. **`More`** *(Control & Operations Hub)*:
     - **Purchases & Stock-In**: Party name, Nepali date (BS), itemized qty & cost, Discount, Shipping Charge, Extra Charges, auto-updating weighted-average product purchase price, and Supplier Ledger.
     - **Sales Return (Credit Note)**: Enter/select a Bill Number to fetch the full original bill, pick return quantities, auto-reverse proportional VAT, restock inventory, and credit/refund the customer.
     - **Monthly VAT & PAN Reports**: Nepali month-by-month (`Shrawan` → `Ashadh`) VAT Sales Register & PAN Sales Register with Taxable/Non-Taxable/13% VAT totals and CSV/Print export.
     - **Profit & Purchase vs. Sales Report**: Average-cost gross profit per product and overall Purchase vs. Sales profit breakdown across any BS date range or Fiscal Year.
     - **Full Due Report**: Aging & limit-usage view of all customer dues (including opening balances) and supplier payables.
     - **Sales Bills History**: Search, view, reprint, or re-share any PAN or VAT bill via WhatsApp.
     - **Company Setup & Fiscal Year**: Company Name, Address, Phone, VAT/PAN No., Fiscal Year (Shrawan 1 auto-configured), Team Staff Google Emails (for 2–3 phones), and Google Drive Backup / Restore + Local JSON/CSV Export.

### Visual Identity & Theme

- **Aesthetic Direction**: Crisp, daylight-legible retail counter precision designed for bright Nepali electronics showrooms and fast thumb operation on Android screens.
- **Color Palette & Mood** (60-30-10 discipline):
  - `--background`: `#F8FAFC` (60% clean neutral canvas)
  - `--surface`: `#FFFFFF` with `#E2E8F0` 1px hairline borders (30% single-elevation flat surfaces; no nested cards-within-cards or thick left accent borders)
  - `--foreground`: `#0F172A` primary ink, `#475569` secondary labels, `#64748B` quiet metadata
  - `--primary`: `#1D4ED8` cobalt blue reserved for primary CTAs, active category/nav states, and focus rings (10% accent budget)
  - Semantic status colors (always paired with text labels): Emerald `#15803D` (`Paid` / `In Stock` / `Profit`), Amber `#B45309` (`Low Stock` / `Near Limit` / `Partial`), Crimson `#B91C1C` (`Out of Stock` / `Over Limit` / `Return`).
- **Typography & Hierarchy**:
  - Display & headings: **Plus Jakarta Sans** (`600`–`700`, `text-wrap: balance`)
  - Body & controls: **DM Sans** (`400`–`500`)
  - Numbers, Prices, Dates & Tax IDs: **JetBrains Mono** with `tabular-nums` strictly for `Rs.` prices, margin %, 13% VAT math, Nepali BS dates (`2083-08-20`), VAT/PAN numbers, and bill numbers.
- **Mobile & Desktop Ergonomics**:
  - **Android Mobile (375px–430px)**: Compact 52px top bar + 60px fixed 5-tab bottom navbar (`Dashboard | Customers | POS | Inventory | More`) staying within the 15% mobile sticky cap; ≥ `44px × 44px` touch targets; slide-up bottom sheets for checkout, payments, and product editing.
  - **Counter Desktop / Tablet (`lg:` 1024px–1440px+)**: Full-width workspace with a 240px left sidebar matching the 5 primary destinations + split POS view (category-tabbed product grid beside a persistent live GST/VAT Cart & Payment panel).
  - **Zero-Pill Metadata**: Unboxed metadata separated by `·` (e.g., `VAT 13% · Margin Rs. 3,200 (16.4%) · Stock 8`), clean `<button>` segmented tabs for category/date filters, and zero decorative pulsing dots.
- **Interactive Feedback & Motion**:
  - Snappy `150ms` compositor-only (`transform`, `opacity`) transitions, instant inline margin/VAT recalculation while editing POS prices, loading skeletons, clear empty states, and confirmation toasts.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Complete Native Bikram Sambat (BS) Engine & Shrawan 1 Fiscal Year**
  - *Chosen Approach*: Embed a deterministic BS ↔ AD lookup calendar engine (covering BS 2070–2095 with exact Nepal month lengths for Baisakh–Chaitra), a custom Nepali Date Picker, and automatic Fiscal Year derivation (`month >= 4 [Shrawan] ? YYYY/(YY+1) : (YYYY-1)/YY`).
  - *Why*: Eliminates external date-library mismatches, works 100% offline on Android phones, and guarantees every bill number, monthly VAT/PAN report, and daily dashboard filter aligns cleanly with Nepal's Shrawan 1 fiscal calendar.

- **Decision 2 — Weighted Average Purchase Costing & Profit Accuracy**
  - *Chosen Approach*: On every purchase save, compute landed cost per unit by distributing `(shippingCharge + extraCharges - discount)` proportionally across purchased items, then update each product's `avgPurchasePrice = ((currentStock * currentAvgCost) + (purchaseQty * landedUnitCost)) / (currentStock + purchaseQty)`. Snapshot `costPriceAtSale` onto every POS line item.
  - *Why*: Electronics purchase prices fluctuate frequently with freight and distributor schemes. Snapshotting the weighted-average cost on each bill ensures historical Daily Sales & Profit Reports stay accurate even when future purchase prices change, while also providing a Total Purchase vs. Total Sales cashflow comparison.

- **Decision 3 — Nepal-Compliant PAN Bill & VAT Bill Formatting**
  - *Chosen Approach*: Maintain separate Fiscal-Year-scoped sequential bill series (`VAT-83/84-0001` vs. `PAN-83/84-0001` vs. `SR-83/84-0001`), compute 13% VAT only on items marked `hasVat: true` when creating a VAT Bill (separating Taxable vs. Non-Taxable subtotals), convert totals into Nepalese Rupees in words, and support both A4 Tax Invoice print and direct `https://wa.me/977...` WhatsApp dispatch.
  - *Why*: Matches Nepal Inland Revenue Department (IRD) billing expectations and directly separates monthly VAT filings from PAN/Normal bill records.

- **Decision 4 — Offline-First Multi-Phone Sync + Google Drive Backup (PWA Stack)**
  - *Chosen Approach*: Installable React + Vite PWA with Service Worker caching + **Firebase Firestore** (`persistentLocalCache` + `persistentMultipleTabManager`) for instant local writes and real-time 2–3 phone sync + **Google Drive (`drive.file`)** for user-owned snapshot backups (with in-memory OAuth tokens and explicit confirmation before any restore/overwrite).
  - *Why*: Solves running locally on 2–3 Android phones over the internet without Play Store friction or server maintenance. (Note: If ever ported to Next.js on Vercel, the exact same Firestore + Drive backend architecture applies since Vercel is stateless.)

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│             Android Phones (2–3 Devices) & Counter Desktop              │
│                Installable PWA (Service Worker + Manifest)              │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼─────────────────────────────────────┐
│                 App Shell, Auth & Nepali BS Date Engine                 │
│  Firebase Google Sign-In │ BS ↔ AD Calendar & Shrawan 1 FY │ Online UI  │
│  Store Workspace + Staff │ In-Memory Drive Token           │ PWA Prompt │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │                                         │
┌───────────────▼───────────────────────┐   ┌─────────────▼───────────────┐
│     Primary 5-Tab Modules & More Hub  │   │   Data & Sync Services      │
│                                       │   │                             │
│  ┌─────────────────────────────────┐  │   │ ┌─────────────────────────┐ │
│  │ 1. Dashboard                    │  │   │ │ Firestore Client SDK    │ │
│  │ • Daily Sales & Profit (BS)     │◄─┼───┼─┤ • IndexedDB Local Cache │ │
│  │ • Due Report & Low Stock Alerts │  │   │ │ • Atomic Batch Writes   │ │
│  └─────────────────────────────────┘  │   │ │ • Real-time onSnapshot  │ │
│  ┌─────────────────────────────────┐  │   │ └────────────┬────────────┘ │
│  │ 2. Customers                    │  │   │              │              │
│  │ • Individual / Business + VAT   │◄─┼───┤              ▼              │
│  │ • Credit Limit & Opening Bal    │  │   │ ┌─────────────────────────┐ │
│  │ • Ledger, Payments & WhatsApp   │  │   │ │ Firebase Cloud          │ │
│  └─────────────────────────────────┘  │   │ │ • Firestore Enterprise  │ │
│  ┌─────────────────────────────────┐  │   │ │ • Hardened Security     │ │
│  │ 3. POS Billing (Nepal)          │  │   │ │   Rules (Owner + Staff) │ │
│  │ • Category Tabs & Price Edit    │◄─┼───┤ └─────────────────────────┘ │
│  │ • PAN Bill vs. VAT Bill (13%)   │  │   │                             │
│  │ • Cash / Online / Credit / Split│  │   │ ┌─────────────────────────┐ │
│  │ • Print Invoice & WhatsApp Send │  │   │ │ Google Drive & Export   │ │
│  └─────────────────────────────────┘  │   │ │ • Drive Backup Upload   │ │
│  ┌─────────────────────────────────┐  │   │ │ • Confirmed Restore     │ │
│  │ 4. Inventory                    │◄─┼───┤ │ • Local JSON / CSV      │ │
│  │ • Image, Avg Cost, Sell, Margin │  │   │ └─────────────────────────┘ │
│  │ • VAT Flag, Low Stock, IMEI     │  │   └─────────────────────────────┘
│  └─────────────────────────────────┘  │
│  ┌─────────────────────────────────┐  │
│  │ 5. More (Control & Modules Hub) │  │
│  │ • Purchases & Supplier Ledger   │  │
│  │ • Sales Return (by Bill No.)    │  │
│  │ • Monthly VAT & PAN Registers   │  │
│  │ • Profit & Margin Analytics     │  │
│  │ • Company Setup & Drive Backup  │  │
│  └─────────────────────────────────┘  │
└───────────────────────────────────────┘
```

### Data Model & State (Firestore Collections under `stores/{storeId}`)

- **`stores/{storeId}`**: `companyName`, `address`, `phone`, `vatPanNo`, `currentFiscalYear` (e.g., `2083/84`), `vatRate` (`13`), `vatBillSeq`, `panBillSeq`, `returnSeq`, `ownerUid`, `ownerEmail`, `staffEmails` (up to 5 staff Google emails).
- **`products/{productId}`**: `name`, `sku`, `category`, `imageUrl` (compressed thumbnail), `purchasePrice` (last purchase cost), `avgPurchasePrice` (weighted average cost), `sellingPrice`, `stockQty`, `lowStockThreshold`, `hasVat` (boolean), `trackSerial` (boolean), `updatedAt`.
- **`serialUnits/{serialId}`**: Optional IMEI/serial registry (`productId`, `serialNumber`, `status`: `in_stock | sold | returned`, `purchaseId`, `saleId`).
- **`customers/{customerId}`**: `name`, `phone`, `address`, `customerType` (`individual | business`), `businessName`, `businessAddress`, `businessPhone`, `vatPanNo`, `needsVatBill` (boolean), `creditLimit`, `openingBalance`, `currentDue`, `updatedAt`.
- **`sales/{saleId}`**: `billNumber`, `billType` (`vat | pan`), `fiscalYear`, `bsDate` (`YYYY-MM-DD`), `bsYear`, `bsMonth` (`1..12`), `customerId`, `customerSnapshot` (name, businessName, phone, address, vatPanNo), `items` (productId, name, qty, unitPrice, originalPrice, costAtSale, hasVat, lineTotal, serialNumbers), `subtotal`, `discount`, `taxableAmount`, `nonTaxableAmount`, `vatAmount`, `grandTotal`, `totalCost`, `grossProfit`, `payments` (`cash`, `online`, `onlineRef`, `credit`), `paidAmount`, `creditDue`, `returnedQtyMap`, `status` (`completed | partial_return | full_return`), `createdByEmail`, `createdAt`.
- **`salesReturns/{returnId}`**: `returnNumber`, `originalSaleId`, `originalBillNumber`, `originalBillType`, `fiscalYear`, `bsDate`, `bsYear`, `bsMonth`, `customerId`, `customerName`, `items` (productId, name, returnQty, unitPrice, costAtSale, hasVat, refundLineTotal), `subtotal`, `vatReversed`, `totalRefund`, `refundMode` (`credit_adjust | cash | online`), `reason`, `createdAt`.
- **`purchases/{purchaseId}`**: `partyName`, `supplierId`, `partyBillNo`, `fiscalYear`, `bsDate`, `bsYear`, `bsMonth`, `items` (productId, name, qty, unitPrice, landedUnitCost, lineTotal), `subtotal`, `discount`, `shippingCharge`, `extraCharges`, `grandTotal`, `paidAmount`, `balanceDue`, `notes`, `createdAt`.
- **`suppliers/{supplierId}`**: `name`, `phone`, `address`, `vatPanNo`, `balancePayable`, `updatedAt`.
- **`payments/{paymentId}`**: `partyType` (`customer | supplier`), `partyId`, `partyName`, `fiscalYear`, `bsDate`, `amount`, `method` (`cash | online | bank`), `reference`, `note`, `createdAt`.

### Interactive Component & State Mapping

- **POS Checkout (`writeBatch`)**: Validates stock availability, inline price edits, payment split (`cash + online + credit === grandTotal`), and warns/blocks if `customer.currentDue + credit > customer.creditLimit` (with owner override option) → atomically writes `sales/{id}`, decrements `products/{id}.stockQty`, updates `serialUnits`, increments `stores/{id}` bill sequence for the bill type, and increments `customers/{id}.currentDue` if `credit > 0` → opens the Nepal VAT/PAN Invoice modal ready for Print or WhatsApp.
- **Purchase Stock-In (`writeBatch`)**: Computes pro-rated landed unit cost (`subtotal - discount + shippingCharge + extraCharges`) and new weighted-average `avgPurchasePrice` for each item → atomically creates `purchases/{id}`, updates `products/{id}` (`stockQty`, `purchasePrice`, `avgPurchasePrice`), creates any `serialUnits`, and updates `suppliers/{id}.balancePayable`.
- **Sales Return by Bill Number (`writeBatch`)**: Queries `sales` by `billNumber` → displays original line items with remaining returnable quantities → on confirm, atomically creates `salesReturns/{id}`, increments `products/{id}.stockQty`, updates `sales/{id}.returnedQtyMap` & `status`, and reduces `customers/{id}.currentDue` (if credit adjustment).
- **Monthly VAT/PAN & Profit Reports**: Filters synced `sales`, `salesReturns`, and `purchases` by selected `fiscalYear` and Nepali `bsMonth` (`Shrawan`–`Ashadh`), rendering IRD-ready VAT/PAN tables, average-cost profit metrics, and one-tap CSV export.
- **Google Drive Backup & Restore**: Uses in-memory OAuth access token with `drive.file` scope to save timestamped store snapshots to Google Drive and requires an explicit confirmation modal detailing snapshot date and record counts before restoring.
