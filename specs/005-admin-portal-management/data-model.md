# Admin Domain & Client State Data Model

**Feature**: `005-admin-portal-management`  
**Date**: 2026-12-17

---

## 1. Admin Navigation & Capability Map (`LiveAdminWorkspace.jsx`)

| Sub-route | Screen Component | Primary API Client | Status |
|---|---|---|---|
| `/admin/products` | `LiveProductsScreen` | `adminCatalog.js` | Live |
| `/admin/products/new`, `/admin/products/:productId` | `LiveProductEditor` + `LiveVariantPanel` + `LiveGalleryPanel` | `adminCatalog.js`, `media.js` | Live |
| `/admin/products/overview` | `LiveProductOverviewScreen` | `adminSales.js` | Live |
| `/admin/products/import` | `LivePendingScreen` (`UC-038` placeholder) | — | Pending Backend API |
| `/admin/taxonomy` | `LiveTaxonomyScreen` | `adminCatalog.js` | Live |
| `/admin/inventory` | `LiveInventoryScreen` + `LiveStockDialog` | `adminInventory.js` | Live |
| `/admin/orders` | `LiveOrdersScreen` | `adminOrders.js` | Live |
| `/admin/cancellation-requests` | `LiveCancellationRequestsScreen` | `adminCancellationRequests.js` | Live |
| `/admin/customers` | `LiveCustomersScreen` | `adminCustomers.js`, `adminPoints.js` | Live |
| `/admin/vouchers` | `LiveVouchersScreen` | `adminVouchers.js` | Live |
| `/admin/statistics` | `LiveStatisticsScreen` (Sales + Behavior tabs) | `adminSales.js`, `adminBehavior.js` | Live |
| `/admin/settings` | `LiveSettingsScreen` (`liveCapabilities.storeSettings`) | `adminStoreSettings.js` | Live (Flagged default ON) |

---

## 2. Core Data Contracts & Precision Types

### Lossless Wire Primitives (`src/api/client.js`)
- **`ExactJsonNumber`**: Immutable wrapper preserving raw numeric lexeme (`raw`) through JSON parsing (`parseJsonLossless`) and serializing without quotes (`stringifyJsonLossless`) for `technicalSpecifications` (`schema_version: 1`).
- **`EXACT_NUMBER_KEYS`**: Symbol metadata recording keys whose >53-bit numeric JSON values are preserved as decimal strings.

### Concurrency & 3-Way Merge Model (`adminErrors.js`)
- **`RevisionPair`**: `{ expectedVersion, expectedTaxonomyVersion? }` sent on Catalog/Taxonomy/Settings updates.
- **`ReconciliationResult`**: `{ autoMerged: string[], keptLocal: string[], converged: string[], conflicts: Array<{ key, base, local, server }>, nextDraft }`.
- **`BoundConflictChoice`**: `{ side: 'local' | 'server', token: makeConflictChoiceToken(revisionKey, conflict) }`.

### Idempotent Command State (`pendingStockCommands.js`, `pendingCashOutCommands.js`)
- **Fields**: `{ key (variantId/userId), operationId / idempotencyKey, generation, status ('inflight' | 'uncertain'), payload, error }`.
- **Invariants**: Automatically clears whenever `tokens.getGeneration()` advances; blocks concurrent replacement while `inflight` or `uncertain`.

### URL Query State (`useListState.js`)
- **`ListQueryState`**: `{ page (BigInt >= 1, capped by maxOffset), size (10 | 25 | 50), q (debounced 300ms), status, sort, category, brand }`.
- Invalid non-positive `page` resets cleanly to `1`; empty filter values are omitted from query serialization.
