# Feature Specification: Admin Portal Management (`LiveAdminWorkspace`)

**Feature Branch**: `005-admin-portal-management`  
**Created**: 2026-12-17  
**Status**: Implemented (Retrospective Spec Kit Documentation)  
**Owner**: Phan Thị Thanh Huyền (Frontend)  
**Input**: Complete Frontend Live Admin Portal implemented in `src/features/admin/**`, `src/api/admin*.js`, `src/api/media.js`, `src/components/AdminBoundary.jsx`, and verified against `Backend-SWE` `main` (`61daa0c`).

---

## 1. User Scenarios & Testing *(mandatory)*

### User Story 1 - Role-Gated Workspace Access & Dual-Mode Shell (Priority: P1)

As an administrator (`ROLE_ADMIN`), I want `/admin/*` to load only the live API workspace in production builds (`LiveAdminWorkspace`), enforce authentication and `ROLE_ADMIN` authorization cleanly (even when `GET /api/me` returns `403` for pure admin accounts), and isolate admin private cache across session changes.

**Why this priority**: Enforces least-privilege administrative access and prevents Mock Preview bundles from leaking into production builds (`App.jsx`, `AdminBoundary.jsx`, `LiveAdminWorkspace.jsx`).

**Independent Test**: Mount `/admin` under guest, customer (`ROLE_USER`), pure admin (`403 /api/me` + `200` probe), and full admin states; inspect production Vite chunk split (`LiveAdminWorkspace` only).

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor or expired recovery session (`SESSION_RECOVERY_REQUIRED`) accessing `/admin/*`, **When** `LiveAdminWorkspace` initializes, **Then** it prompts/routes cleanly to login with return target preserved or requires explicit re-login without infinite retry loops.
2. **Given** an authenticated `ROLE_USER` (`demo_browse`), **When** `GET /api/admin/catalog/products?page=0&size=1` returns `403`, **Then** `LiveAdminWorkspace` renders the access-denied screen (*"Không có quyền quản trị viên"*).
3. **Given** a pure `ROLE_ADMIN` account (lacking `ROLE_USER`), **When** `GET /api/me` returns `403` while `GET /api/admin/catalog/products?page=0&size=1` returns `200`, **Then** `LiveAdminWorkspace` loads normally with sidebar drawer, focus trap, and confirmation logout.
4. **Given** a mock-only production build (`!DEV && !VITE_API_URL`), **When** visiting `/admin`, **Then** `AdminBoundary.jsx` fails closed without bundling `AdminWorkspace.jsx`.

---

### User Story 2 - Catalog, Variants, Typed Specs, Taxonomy & 3-Step S3 Media (Priority: P1)

As an admin catalog manager, I want full CRUD for products, variants, typed `schema_version: 1` specifications, hierarchical categories/brands, and 3-step S3 gallery images with publication readiness checks, archive confirmation, and 3-way stale version conflict resolution (`409`).

**Why this priority**: Core e-commerce catalog operations (`UC-032`..`UC-037`, `UC-042`, `UC-043`) with zero silent data loss during concurrent admin edits.

**Independent Test**: Run `adminLiveApi.test.js` + `AdminFixes.test.jsx` covering product transitions, typed specs (`ExactJsonNumber`), 3-step `media.js` upload, category descendant exclusion, and `reconcileThreeWay` conflict binding.

**Acceptance Scenarios**:

1. **Given** a newly created draft product lacking variants or gallery images, **When** `LiveProductEditor` evaluates readiness, **Then** publication displays missing prerequisites; once a variant and S3 image exist, **Publish** succeeds and **Archive** presents an explicit confirmation modal that locks mutations until **Restore**.
2. **Given** two admins concurrently edit the same product/variant/category/brand causing `409 CATALOG_STALE_VERSION`, **When** the admin clicks reload, **Then** `reconcileThreeWay` (`adminErrors.js`) auto-merges untouched fields and requires explicit per-field `local`/`server` selection bound via `makeConflictChoiceToken`.
3. **Given** gallery upload in `LiveGalleryPanel`, **When** an image `.jpg`/`.png`/`.webp` is uploaded, **Then** the client requests `POST /api/image-uploads`, performs a headerless `PUT` to signed S3 URL, calls `POST /api/image-uploads/{imageId}/complete`, attaches to product, and supports primary/reorder/remove with `expectedVersion`.
4. **Given** category editing in `LiveTaxonomyScreen`, **When** choosing `parentCategoryId`, **Then** the category itself and all descendants are excluded to prevent cycles, and `listAllAdminTaxonomy` deduplicates pages.

---

### User Story 3 - Inventory Management with Idempotent Offline-Safe Commands (Priority: P1)

As an admin warehouse operator, I want to search inventory levels, view immutable stock movement history, and execute replenishments or stock corrections guarded by reservation floors and client `operationId` idempotency stores.

**Why this priority**: Prevents duplicate stock increments/decrements if network drops or dialog unmounts during a pending mutation (`pendingStockCommands.js`).

**Independent Test**: Verify `LiveStockDialog` + `pendingStockCommands.js` unit tests (`adminLiveApi.test.js`) across unmount, `status === 0` ambiguous failure, retry with identical `operationId`, and session change clearing.

**Acceptance Scenarios**:

1. **Given** a replenishment (`replenishAdminInventory`) or correction (`correctAdminInventory`) fails ambiguously (`status === 0` or `5xx`), **When** `pendingStockCommands` retains the unresolved `operationId` as `uncertain`, **Then** inputs lock and offer **"Thử lại cùng mã thao tác"** or **"Bắt đầu thao tác mới"**, even across dialog unmount/remount, and clear on session change.
2. **Given** a correction would push stock below `reserved` quantity, **When** `POST /api/admin/inventory/variants/{variantId}/corrections` rejects with `409`, **Then** `formatAdminError` renders explicit `onHand`, `reserved`, and `available` reservation floor details.

---

### User Story 4 - Orders, Paid VNPay Cancellation Requests, Customers, Points Cash-Out & Vouchers (Priority: P1)

As an admin operations manager, I want to inspect/advance customer orders (while blocking unsafe direct cancellation on paid VNPay orders), approve/reject VNPay cancellation requests, suspend/reactivate customers, process idempotent points cash-outs, and manage promotions/vouchers (`categoryId`, `claimableByCode`).

**Why this priority**: Protects financial settlement accuracy (`Long` >53-bit VND amounts, VNPay refund-to-points workflow, single-grant voucher immutability).

**Independent Test**: Verify `adminOrders.js`, `adminCancellationRequests.js`, `adminCustomers.js`, `adminPoints.js` (`pendingCashOutCommands.js`), `adminVouchers.js` contracts in `adminLiveApi.test.js` and `AdminFixes.test.jsx`.

**Acceptance Scenarios**:

1. **Given** an order paid via `VNPAY` (`LiveOrdersScreen`), **When** order detail renders, **Then** the direct cancel button is suppressed, directing admins to `/admin/cancellation-requests` (`LiveCancellationRequestsScreen`) to execute `POST .../approve` (empty body) or `POST .../reject` (optional reason).
2. **Given** an admin performs a points cash-out in `LiveCustomersScreen`, **When** `POST /api/admin/users/{userId}/points/cash-out` uses `Idempotency-Key` from `pendingCashOutCommands`, **Then** 64-bit `Long` points/VND values preserve full precision (`parseJsonLossless` + `BigInt` formatting) and network drops stay retry-safe.
3. **Given** a voucher has been granted or claimed, **When** editing in `LiveVouchersScreen`, **Then** economic fields remain frozen while allowed metadata (and `claimableByCode` if enabled) stays editable, with reload resetting dirty baseline/errors cleanly (`AdminFixes.test.jsx`).

---

### User Story 5 - Sales Statistics, CSV Export, Behavior Analytics & Store Settings (Priority: P1)

As a store owner, I want URL-synchronized analytics (`/admin/statistics`, `/admin/products/overview`), timezone-aware CSV export, and feature-flagged Store Settings (`LiveSettingsScreen`) with shipping/payment configuration, banner uploads, featured products, 3-way conflict resolution, and revision history.

**Why this priority**: Provides operational visibility and safe storefront configuration without breaking live checkout payment availability.

**Independent Test**: Run `AdminFixes.test.jsx` (blocking Store Settings save when only unconfigured `integrationAvailable === false` payment methods remain enabled; outdated GET after PUT protection) and `adminLiveApi.test.js` (CSV BOM/CORS filename fallback, URL paging `BigInt` bounds).

**Acceptance Scenarios**:

1. **Given** `LiveSettingsScreen` has `VNPAY` (`integrationAvailable: false`) enabled and `COD` disabled, **When** the admin tries to save, **Then** `validateStoreSettingsDraft` / `LiveSettingsScreen` blocks submission so customer checkout cannot lose all usable payment methods.
2. **Given** `LiveStatisticsScreen` exports `/api/admin/sales/statistics/export`, **When** `Content-Disposition` is blocked by CORS, **Then** `adminSales.js` falls back cleanly to a deterministic filename and handles UTF-8 BOM.
3. **Given** URL query filtering (`status`, `sort`, `category`, `brand`, `page`, `size`) in `LiveProductsScreen`, `LiveInventoryScreen`, `LiveOrdersScreen`, `LiveStatisticsScreen`, and `LiveProductOverviewScreen`, **When** invalid `?page=` or oversized offsets exceed `maxOffset`, **Then** `useListState.js` (`parsePageParam` with `BigInt`) clamps/normalizes URL params cleanly without blank strings leaking.

---

### Explicit Scope Boundaries

- **CSV Bulk Import (`/admin/products/import`, `UC-038`)**: Renders `LivePendingScreen` in live mode because `Backend-SWE` `main` (`61daa0c`) does not yet ship a bulk CSV import endpoint (mock parser `importModel.js` + `ImportScreen.jsx` retained for future backend parity).
- **Review Moderation (`/admin/reviews`, `UC-050`)**: Permanently de-scoped and removed from navigation and routes (`242488e`, `2206b75`).

---

## 2. Requirements *(mandatory)*

- **FR-001**: Admin routing MUST lazy-load `LiveAdminWorkspace` for `/admin/*` in production API mode and fail closed via `AdminBoundary` when mock-only.
- **FR-002**: JSON transport MUST use `parseJsonLossless`, `stringifyJsonLossless`, and `ExactJsonNumber` (`client.js`) for >53-bit IDs, versions, stock quantities, and 30-digit VND amounts.
- **FR-003**: URL list states (`useListState.js`) MUST validate `size in [10, 25, 50]`, validate `page` via `BigInt` against `maxOffset`, debounce search (`300ms`), and strip blank query filters.
- **FR-004**: Concurrent edit screens (`LiveProductEditor`, `LiveVariantPanel`, `LiveTaxonomyScreen`, `LiveSettingsScreen`) MUST reconcile `409` stale conflicts via `reconcileThreeWay` + bound conflict choice tokens.
- **FR-005**: Mutating inventory replenishments/corrections and points cash-outs MUST maintain external idempotency command stores (`pendingStockCommands`, `pendingCashOutCommands`) keyed by session generation.
- **FR-006**: `LiveSettingsScreen` visibility MUST obey `liveCapabilities.js` (`VITE_ADMIN_STORE_SETTINGS_ENABLED`) and block saves leaving zero configured payment methods (`integrationAvailable !== false`).

---

## 3. Success Criteria *(mandatory)*

- **SC-001**: All admin API, lossless JSON, 3-way reconciliation, idempotent store, validation, and component tests pass cleanly in `tests/adminLiveApi.test.js`, `tests/adminCatalog.test.js`, `tests/adminOperations.test.js`, `tests/navigation.test.js`, and `tests/components/AdminFixes.test.jsx`.
- **SC-002**: Production `npm run build` produces clean split chunks (`LiveAdminWorkspace-*.js`) without bundling Mock Preview modules (`AdminWorkspace.jsx`).
