# Implementation Plan: Admin Portal Management (`LiveAdminWorkspace`)

**Branch**: `005-admin-portal-management` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)  
**Owner**: Phan Thị Thanh Huyền (Frontend)

---

## Summary

Implement the complete React live administrative portal (`/admin/*`) connected to `Backend-SWE` REST APIs (`main` `61daa0c`), incorporating lossless >53-bit JSON serialization, 3-way optimistic concurrency reconciliation, external idempotency stores for inventory and points cash-out, 3-step direct-to-S3 media uploads, URL-synchronized query filtering, and pure `ROLE_ADMIN` session authorization.

---

## Technical Context

- **Language / Framework**: React 18, React Router v6, TanStack Query (`QueryClient` with `refetchOnWindowFocus: false` + structural sharing preserving `ExactJsonNumber`), Vite
- **API Layer**: 10 admin modules (`src/api/admin*.js`) + `src/api/media.js` + lossless `src/api/client.js`
- **Feature Modules**: `src/features/admin/` (`adminErrors.js`, `useListState.js`, `shared.jsx`, `admin.css`) + `src/features/admin/live/` (`LiveAdminWorkspace.jsx`, 11 live screens/panels, `pendingStockCommands.js`, `pendingCashOutCommands.js`, `liveCapabilities.js`)
- **Testing Stack**: Node test runner (`tests/adminLiveApi.test.js`, `adminCatalog.test.js`, `adminOperations.test.js`, `navigation.test.js`) + Vitest + React Testing Library (`tests/components/AdminFixes.test.jsx`)

---

## Constitution Check

| Principle | Compliance | Verification |
|---|---|---|
| **I. Security & Fail-Closed Auth** | Pass | `AdminBoundary.jsx` blocks unauthorized mock-only builds; `LiveAdminWorkspace.jsx` verifies `ROLE_ADMIN` probe; `AuthProvider.clearPrivate` clears `['admin']` TanStack queries on logout/session swap. |
| **II. Separation of Concerns** | Pass | REST contracts isolated in `src/api/admin*.js`; domain formatting/reconciliation isolated in `adminErrors.js`; URL pagination isolated in `useListState.js`; UI kept cleanly modularized across `live/*.jsx`. |
| **III. Lossless Wire Precision** | Pass | `parseJsonLossless`, `stringifyJsonLossless`, and `ExactJsonNumber` protect 64-bit IDs, integer quantities, `BigDecimal` VND amounts (30 digits), and JSON specs (`schema_version: 1`). |
| **IV. Resiliency & Idempotency** | Pass | `reconcileThreeWay` + bound tokens protect concurrent edits; `pendingStockCommands` & `pendingCashOutCommands` preserve `operationId` / `Idempotency-Key` across dialog unmounts and `status === 0` retries. |

---

## Implemented Architecture Layout

```text
Frontend-SWE/src/
├── api/
│   ├── client.js                       # Lossless JSON + single-flight refresh + generation fence
│   ├── media.js                        # 3-step presigned S3 upload (product gallery & banners)
│   ├── adminCatalog.js                 # Products, variants, specs v1, categories, brands, gallery
│   ├── adminInventory.js               # Variants stock read, history, replenish, correct
│   ├── adminOrders.js                  # Orders list/detail, COMPLETED/CANCELLED status
│   ├── adminCancellationRequests.js    # VNPAY cancellation queue approve/reject
│   ├── adminCustomers.js               # Customers search/detail, suspend/reactivate
│   ├── adminPoints.js                  # Customer points ledger + idempotent cash-out
│   ├── adminVouchers.js                # Vouchers CRUD (30-digit exact VND), status, grants
│   ├── adminSales.js                   # Sales overview, statistics (tz/compare), CSV export
│   ├── adminBehavior.js                # Behavior analytics overview (7/30/90 days)
│   └── adminStoreSettings.js           # Settings GET/PUT, revisions, banner upload
├── components/AdminBoundary.jsx        # Fail-closed boundary when live admin disabled
└── features/admin/
    ├── AdminWorkspace.jsx              # Dev-only Mock Preview shell
    ├── adminErrors.js                  # Error mapping, money/date formatters, 3-way merge, validators
    ├── useListState.js                 # URL search params, BigInt page validation, 300ms debounce
    ├── shared.jsx                      # Shared admin UI primitives (Table, Panel, Pagination, Alert)
    └── live/
        ├── LiveAdminWorkspace.jsx      # Auth & ROLE_ADMIN gate, responsive drawer, routes
        ├── liveCapabilities.js         # Feature flags (StoreSettings, claimableByCode)
        ├── LiveShared.jsx              # AdminErrorAlert + LivePendingScreen (UC-038 placeholder)
        ├── LiveProductsScreen.jsx      # Product catalog list, URL filters, lifecycle actions
        ├── LiveProductEditor.jsx       # Product form, readiness, Archive confirmation, 3-way merge
        ├── LiveVariantPanel.jsx        # Variants CRUD, options, specs v1, 3-way merge
        ├── LiveGalleryPanel.jsx        # 3-step S3 upload, pending attach retry, reorder, primary
        ├── LiveTaxonomyScreen.jsx      # Category tree (cycle-safe) & Brands CRUD, 3-way merge
        ├── LiveInventoryScreen.jsx     # Inventory table + history drawer
        ├── LiveStockDialog.jsx         # Replenish/correct modal bound to pendingStockCommands
        ├── pendingStockCommands.js     # External useSyncExternalStore idempotency manager
        ├── LiveOrdersScreen.jsx        # Orders list/detail, Payment summary, VNPAY direct-cancel guard
        ├── LiveCancellationRequestsScreen.jsx # VNPAY paid-order cancellation approval/rejection
        ├── LiveCustomersScreen.jsx     # Customers + Points wallet ledger & Cash-out modal
        ├── pendingCashOutCommands.js   # External Idempotency-Key store for cash-out retries
        ├── LiveVouchersScreen.jsx      # Vouchers list/create/edit/grant + reload sync
        ├── LiveStatisticsScreen.jsx    # Sales statistics, comparison KPIs, CSV export & Behavior tab
        ├── LiveProductOverviewScreen.jsx # Per-product sales metrics (URL-synced)
        └── LiveSettingsScreen.jsx      # Store config, shipping, paymentMethods, branches, banners, 3-way merge
```
