# API Contracts: Admin Portal REST Endpoints

**Feature**: `005-admin-portal-management`  
**Base URL**: `VITE_API_URL` (Local default `http://localhost:18081`)  
**Authorization**: `Authorization: Bearer <accessToken>` (`ROLE_ADMIN` required; pure JSON precision via `parseJsonLossless`/`stringifyJsonLossless`)

---

## 1. Catalog, Variants, Taxonomy & Gallery (`src/api/adminCatalog.js` & `media.js`)

| Action | Method & Endpoint | Notes |
|---|---|---|
| List products | `GET /api/admin/catalog/products` | Supports `page`, `size`, `q`, `status` (repeatable), `sort`, `categoryId`, `brandId` |
| Product CRUD & transitions | `GET / POST / PATCH /api/admin/catalog/products[/{productId}]`, `POST .../products/{productId}/{action}` | Actions: `publish`, `archive`, `restore` with `expectedVersion`/`expectedTaxonomyVersion` |
| Variants CRUD & toggle | `GET / POST /api/admin/catalog/products/{productId}/variants`, `PATCH .../variants/{variantId}`, `POST .../variants/{variantId}/{enable\|disable}` | Supports `expectedVersion` |
| Typed Specifications v1 | `GET / PUT /api/admin/catalog/products/{productId}/variants/{variantId}/specifications` | Preserves `ExactJsonNumber` for numeric spec attributes |
| Categories & Brands | `GET / POST / PATCH / DELETE /api/admin/catalog/categories[/{id}]`, `/brands[/{id}]` | Concurrency query params (`expectedVersion`, `expectedTaxonomyVersion`) |
| 3-Step S3 Media Upload | `POST /api/image-uploads` -> raw headerless `PUT <uploadUrl>` -> `POST /api/image-uploads/{imageId}/complete` | `src/api/media.js` with auto-refresh before presigned call |
| Product Gallery | `GET / POST /api/admin/catalog/products/{productId}/images`, `PUT .../primary`, `PUT .../order`, `DELETE .../images/{imageId}` | Reorder, primary switch, and safe delete |

---

## 2. Inventory (`src/api/adminInventory.js`)

| Action | Method & Endpoint | Payload / Params |
|---|---|---|
| List / Detail / History | `GET /api/admin/inventory/variants`, `.../{variantId}`, `.../{variantId}/history` | `page`, `size`, `q`, `status` |
| Replenish | `POST /api/admin/inventory/variants/{variantId}/replenishments` | `{ operationId, delta, reason }` (string exact integers, idempotent) |
| Correct | `POST /api/admin/inventory/variants/{variantId}/corrections` | `{ operationId, delta, reason }` (enforces `reserved` floor) |

---

## 3. Orders & VNPAY Cancellation Requests (`adminOrders.js`, `adminCancellationRequests.js`)

| Action | Method & Endpoint | Notes |
|---|---|---|
| List / Detail Orders | `GET /api/admin/orders`, `GET /api/admin/orders/{orderId}` | Includes `payment` & `transitions` |
| Update Order Status | `PATCH /api/admin/orders/{orderId}/status` | `{ status, reason? }` (`COMPLETED` / `CANCELLED`; VNPAY direct cancel suppressed in UI) |
| List / Detail Cancellation Requests | `GET /api/admin/order-cancellation-requests[/{requestId}]` | Query filter `status` |
| Approve / Reject Request | `POST .../order-cancellation-requests/{requestId}/approve` (empty body), `POST .../reject` (`{ reason? }`) | Approves refund-to-points workflow |

---

## 4. Customers, Points Wallet & Vouchers (`adminCustomers.js`, `adminPoints.js`, `adminVouchers.js`)

| Action | Method & Endpoint | Notes |
|---|---|---|
| List / Detail Customers | `GET /api/admin/customers[/{customerId}]` | Search by field/query, status filter |
| Suspend / Reactivate | `PATCH /api/admin/customers/{customerId}/status` | Exact 3-key command payload |
| Points Ledger | `GET /api/admin/users/{userId}/points` | `page`, `size` (>53-bit lossless numbers) |
| Cash-out Points | `POST /api/admin/users/{userId}/points/cash-out` | `Idempotency-Key` header via `createCashOutIdempotencyKey()` |
| Vouchers CRUD / Status / Grant | `GET / POST /api/admin/vouchers`, `GET / PATCH .../vouchers/{id}`, `PATCH .../status`, `POST .../grants` | Supports 30-digit VND amounts, `claimableByCode`, `categoryId` |

---

## 5. Sales, Behavior & Store Settings (`adminSales.js`, `adminBehavior.js`, `adminStoreSettings.js`)

| Action | Method & Endpoint | Notes |
|---|---|---|
| Sales Overview / Statistics | `GET /api/admin/sales/overview`, `GET /api/admin/sales/statistics` | Pairs `from`/`to` UTC instants strictly; supports timezone & period compare |
| Sales CSV Export | `GET /api/admin/sales/statistics/export` | Handles UTF-8 BOM + deterministic fallback filename when `Content-Disposition` blocked by CORS |
| Behavior Overview | `GET /api/admin/behavior/overview?days={7\|30\|90}` | Analytics summary |
| Store Settings & Revisions | `GET / PUT /api/admin/store-settings`, `GET .../store-settings/revisions` | Profile, `shippingFee`, `paymentMethods`, branches, banners, featured products, 3-step banner upload |
