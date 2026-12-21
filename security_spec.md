# Security Specification — Nissy Glow Firestore Rules

## 1. Data Invariants
1. **Strict RBAC Isolation**: Only verified Google accounts `solasalemanramirez@gmail.com` (`super_admin`) and `nissyglow09@gmail.com` (`backup_admin`, when `admins/backup.active != false`) hold administrative privileges. Customer profiles in `/users/{userId}` never carry `role` or `permissions` fields.
2. **Wholesale Cost Isolation**: `costPrice` is strictly isolated in `/product_costs/{productId}` (admin-only read/write) and never stored in public `/products/{productId}`.
3. **PII Isolation**: Customer PII (`users`, `orders`, `order_proofs`, `inquiries`) is restricted to `request.auth.uid == resource.data.userId` (or document `{userId}`) and authorized admins. Public order tracking lives in PII-free `/order_tracking/{referenceCode}` with `list` disabled (`allow list: if false`).
4. **Order Integrity & Payment Fraud Prevention**: Newly created orders MUST have `userId == request.auth.uid`, `paymentVerified == false`, `stockDeducted == false`, and `status in ['pendiente_pago', 'pedido_recibido']`. Only authorized admins can mark `paymentVerified = true`, deduct stock, or transition status. Terminal states (`entregado`, `cancelado`) block non-admin mutations.
5. **Atomicity & Temporal Integrity**: Orders and `order_tracking/{referenceCode}` enforce `existsAfter()` cross-checks on creation. Every `createdAt` / `updatedAt` field must match `request.time`.
6. **Volumetric Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces explicit `.size()` bounds, and every array enforces `.size() <= MAX`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Request with `email: 'solasalemanramirez@gmail.com'` and `email_verified: false` writing to `/products/prod-1`.
2. **Self-Assigned Admin Escalation**: Authenticated customer writing `{ role: 'super_admin' }` to `/users/{uid}` or writing to `/admins/backup`.
3. **Shadow Field Injection on User Profile**: Authenticated customer creating `/users/{uid}` with extra field `isAdmin: true`.
4. **Cross-User Profile Read**: Customer A calling `get` on `/users/{customerB}` or `list` on `/users`.
5. **Blanket Order List Scraping**: Authenticated customer calling `list` on `/orders` without `where('userId', '==', uid)` filter.
6. **Pre-Paid Order Forgery**: Customer creating `/orders/{orderId}` with `paymentVerified: true` or `status: 'pago_confirmado'`.
7. **Orphan Tracking Spoof**: Customer creating `/order_tracking/NG-2026-9999` without an atomic `/orders/{orderId}` document.
8. **Wholesale Cost Leak**: Unauthenticated visitor or customer reading `/product_costs/prod-0d69485c`.
9. **ID Poisoning Attack**: Malicious write to `/products/<2KB_string>` or ID containing slashes/spaces.
10. **Client Timestamp Forgery**: Creating `/orders/{orderId}` with client-backdated `createdAt` not equal to `request.time`.
11. **Terminal State Tampering**: Customer updating an already `'entregado'` or `'cancelado'` order.
12. **Unbounded Array / Blob Exhaustion**: Writing > 8 image refs to `/products/{id}` or > 350KB payload to `/product_media/{id}`.
