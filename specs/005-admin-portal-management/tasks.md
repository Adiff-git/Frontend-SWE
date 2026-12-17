# Tasks: Admin Portal Management (`LiveAdminWorkspace`)

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md)  
**Owner**: Phan Thị Thanh Huyền (Frontend)  
**Status**: Completed (Backfilled from live admin commits through `d0a15da`)

---

## Phase 1: Core Infrastructure, Lossless Wire & Security

- [x] **T001** Implement `parseJsonLossless`, `stringifyJsonLossless`, `ExactJsonNumber`, and `EXACT_NUMBER_KEYS` in `src/api/client.js` and lossless structural sharing in `QueryClient` (`src/main.jsx`).
- [x] **T002** Implement fail-closed `AdminBoundary.jsx` and split `App.jsx` lazy-loading (`LiveAdminWorkspace` for live API / production builds vs DEV-only `AdminWorkspace`).
- [x] **T003** Implement `src/features/admin/adminErrors.js` (`formatAdminError`, `money`, `formatInteger`, `reconcileThreeWay`, `makeConflictChoiceToken`, `getBoundConflictChoice`, spec/option/voucher/settings validators, date helpers).
- [x] **T004** Implement `src/features/admin/useListState.js` (`parsePageParam` with `BigInt` overflow bounds, `size in [10, 25, 50]`, blank filter stripping, `useUrlSyncedInput` 300ms debounce).

---

## Phase 2: Admin API Clients (`src/api/admin*.js` & `media.js`)

- [x] **T005** Implement `src/api/adminCatalog.js` + `src/api/media.js` (products, transitions, variants, specs v1, categories, brands, `listAllAdminTaxonomy`, 3-step S3 image upload & gallery management).
- [x] **T006** Implement `src/api/adminInventory.js` (variants list/detail/history, replenishments, corrections).
- [x] **T007** Implement `src/api/adminOrders.js` + `src/api/adminCancellationRequests.js` (orders list/detail/status, VNPAY queue approve/reject).
- [x] **T008** Implement `src/api/adminCustomers.js` + `src/api/adminPoints.js` (customer list/detail/suspend/reactivate, customer points wallet & idempotent cash-out).
- [x] **T009** Implement `src/api/adminVouchers.js` (30-digit exact VND money, `claimableByCode`, `categoryId`, status toggle, grants).
- [x] **T010** Implement `src/api/adminSales.js`, `src/api/adminBehavior.js`, and `src/api/adminStoreSettings.js` (sales overview, statistics + timezone/compare, CSV export CORS fallback, behavior analytics, store settings PUT + revisions + banner S3 upload).

---

## Phase 3: Live Admin Workspace & Feature Screens (`src/features/admin/live/`)

- [x] **T011** Build `LiveAdminWorkspace.jsx` (`ROLE_ADMIN` probe, responsive sidebar drawer, focus trap, private query clearing, `liveCapabilities.js` integration).
- [x] **T012** Build Catalog UI: `LiveProductsScreen.jsx`, `LiveProductEditor.jsx` (readiness, archive confirmation, 3-way merge), `LiveVariantPanel.jsx`, `LiveGalleryPanel.jsx`, `LiveTaxonomyScreen.jsx`.
- [x] **T013** Build Inventory UI: `LiveInventoryScreen.jsx`, `LiveStockDialog.jsx`, and external `pendingStockCommands.js` store.
- [x] **T014** Build Operations UI: `LiveOrdersScreen.jsx` (with VNPAY direct-cancel suppression), `LiveCancellationRequestsScreen.jsx`, `LiveCustomersScreen.jsx` + `pendingCashOutCommands.js`, `LiveVouchersScreen.jsx` (with `handleReload` sync).
- [x] **T015** Build Analytics & Settings UI: `LiveStatisticsScreen.jsx`, `LiveProductOverviewScreen.jsx`, `LiveSettingsScreen.jsx` (blocking save if no `integrationAvailable !== false` payment method enabled), and `LivePendingScreen.jsx` for `UC-038`.

---

## Phase 4: Verification

- [x] **T016** Author & pass `tests/adminLiveApi.test.js`, `tests/adminCatalog.test.js`, `tests/adminOperations.test.js`, `tests/navigation.test.js`, and `tests/components/AdminFixes.test.jsx`.
- [x] **T017** Verify `npm test`, `npm run lint`, and `npm run build` chunk isolation (`LiveAdminWorkspace-*.js`).
