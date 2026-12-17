# Spec Kit Implementation & Cross-Repo Audit Review: Admin Portal

**Feature**: `005-admin-portal-management`  
**Audit Date**: 2026-12-17  
**Reviewed Against**: `Frontend-SWE` (`d0a15da`), `Backend-SWE` `main` (`61daa0c`), `Frontend-SWE/ADMIN_GUIDE.md` (§6.5 & §7), and `docs-SWE/PA4/Use-Case Model/Use-Case Model.md`  
**Auditors**: Phan Thị Thanh Huyền, Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

## 1. Purpose

Retrospective Spec Kit compliance review covering the live Admin Portal (`LiveAdminWorkspace` and all 10 `admin*.js` API modules), documenting implemented capabilities, test coverage, PA4 Use-Case alignment, and tracked cross-repo limitations.

---

## 2. Story & Use-Case Alignment Matrix

| Spec Story / PA4 Use Cases | Implemented Screen & API Module | Verification Evidence | Status |
|---|---|---|---|
| **US1: Admin Shell & Access (`ROLE_ADMIN` probe)** | `LiveAdminWorkspace.jsx`, `AdminBoundary.jsx`, `App.jsx` | `navigation.test.js`, Chrome/live verification (`ADMIN_GUIDE.md` §6.5), `vite build` split | **PASS** |
| **US2: Catalog, Variants, Specs, Taxonomy, Gallery (`UC-032`..`UC-037`, `UC-042`, `UC-043`)** | `LiveProductsScreen`, `LiveProductEditor`, `LiveVariantPanel`, `LiveGalleryPanel`, `LiveTaxonomyScreen`, `adminCatalog.js`, `media.js` | `adminLiveApi.test.js`, `adminCatalog.test.js` | **PASS** |
| **US3: Inventory & Idempotency (`UC-039`..`UC-041`)** | `LiveInventoryScreen`, `LiveStockDialog`, `pendingStockCommands.js`, `adminInventory.js` | `adminLiveApi.test.js` (unmount retention, `status === 0` retry, reservation floor `409`) | **PASS** |
| **US4: Orders, VNPAY Cancel, Customers, Points, Vouchers (`UC-044`..`UC-049`)** | `LiveOrdersScreen`, `LiveCancellationRequestsScreen`, `LiveCustomersScreen`, `pendingCashOutCommands.js`, `LiveVouchersScreen`, `adminOrders.js`, `adminCancellationRequests.js`, `adminCustomers.js`, `adminPoints.js`, `adminVouchers.js` | `adminLiveApi.test.js`, `AdminFixes.test.jsx` (cash-out precision, reload sync, VNPAY guard) | **PASS** |
| **US5: Statistics, CSV, Behavior & Store Settings (`UC-051`, `UC-052`)** | `LiveStatisticsScreen`, `LiveProductOverviewScreen`, `LiveSettingsScreen`, `adminSales.js`, `adminBehavior.js`, `adminStoreSettings.js` | `adminLiveApi.test.js` (BOM/CORS filename, `parsePageParam`), `AdminFixes.test.jsx` (payment availability block, stale GET after PUT) | **PASS** |
| **CSV Bulk Import (`UC-038`)** | `LivePendingScreen` in `LiveAdminWorkspace.jsx` (`ImportScreen.jsx` mock retained) | Tracked as `BE-16` (`#59`) pending Backend batch API | **PENDING BE** |
| **Review Moderation (`UC-050`)** | Removed from routes/sidebar & PA4 Use-Case Model | Deliberately de-scoped by team (`242488e`, `2206b75`) | **DROPPED** |

---

## 3. Tracked Technical Debt & Backend Dependencies (`ADMIN_GUIDE.md` §7)

- **Frontend P2**:
  - `tasks/admin-live-integration/browser-smoke.mjs` & `live-backend-smoke.mjs` retain machine-specific `AppData/Local/Temp` Playwright import paths.
  - `/admin/products/import` awaits Backend CSV batch API (`BE-16` / `#59`).
- **Backend Tracked Issues (`BE-01`..`BE-16` in `Backend-SWE`)**:
  - `BE-01` (`#41`): Missing admin `SHIPPING` order transition between `PENDING`/`CONFIRMED` and `COMPLETED`.
  - `BE-02` (`#42`): Admin inventory availability ignores `ACTIVE` `checkout_holds`.
  - `BE-11` (`#51`): Backend `StoreSettingsValidator` / `StoreSettingsServiceImpl` lacks active-method `integrationAvailable` guard (frontend already enforces this guard in `LiveSettingsScreen` / `adminErrors.js`).
  - `BE-14` (`#54`): `AdminSalesCsvExporter` prepends `'` on negative percentage strings.

---

## 4. Verification Status

- Frontend automated suites (`npm test`: Node test runner + Vitest, including `adminLiveApi.test.js` and `AdminFixes.test.jsx`) + `npm run lint` + `npm run build` pass cleanly on `Frontend-SWE`.
- Cross-repo audit notes synchronized with `docs-SWE/PA4/Use-Case Model/Use-Case Model.md` and `docs-SWE/PA5/Test Plan/Test-Plan.md`.
