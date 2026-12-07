# VoltDesk Nepal — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Master Gate Membership**: Every subcollection under `/stores/{storeId}/...` derives authorization strictly from the parent `/stores/{storeId}` document (`ownerUid == request.auth.uid` OR `request.auth.token.email_verified == true && request.auth.token.email.lower() in store.staffEmails`). Revoking a staff email from `staffEmails` immediately revokes access across all subcollections.
2. **Tiered Identity**: Only `ownerUid` can edit company profile (`companyName`, `address`, `phone`, `vatPanNo`, `staffEmails`, `ownerUid` immutable) or delete store records. Authorized staff can bill sales, log purchases, manage inventory/customers, process sales returns, and increment bill sequence counters (`vatBillSeq`, `panBillSeq`, `returnSeq`, `updatedAt`).
3. **Strict Schema & Size Bounds**: Every document write validates required + allowed keys (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update), strict types, string `.size()` limits, bounded list lengths (`staffEmails.size() <= 5`, `items.size() <= 100`), and server-enforced timestamps (`request.time`).
4. **Terminal State & Immutability**: `salesReturns`, `purchases`, and `payments` are append-only audit ledgers (no arbitrary updates); `sales` documents only permit updating `returnedQtyMap`, `status`, and `updatedAt` while not already `full_return`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **Unauthenticated Read/Write**: Reading `/stores/{storeId}/products` without `request.auth`.
2. **Email Spoofing**: Accessing a store as a staff email with `email_verified: false`.
3. **Owner Hijack**: Creating `/stores/{storeId}` with `ownerUid != request.auth.uid`.
4. **Shadow Field Injection**: Creating a product with an extra ghost field `{ isAdmin: true }`.
5. **Path ID Poisoning**: Creating a document with a 200-char or invalid-character ID (`../evil`).
6. **Privilege Escalation by Staff**: A staff user attempting to mutate `staffEmails` or `ownerUid` on `/stores/{storeId}`.
7. **Timestamp Forgery**: Creating a sale with a client-forged `createdAt` instead of `request.time`.
8. **Unbounded Array DoS**: Submitting `staffEmails` with > 5 emails or `items` with > 100 items.
9. **Value Poisoning on Update**: Updating `stockQty` on a product with a string `"999"` instead of a number.
10. **Terminal State Bypass**: Modifying a `sales` document whose `status == 'full_return'`.
11. **Cross-Store Data Scraping (`allow list`)**: Listing `/stores` belonging to another user's `ownerUid`.
12. **PII Leak**: Reading `/stores/{storeId}/customers/{customerId}` by a signed-in user who is neither owner nor in `staffEmails`.
