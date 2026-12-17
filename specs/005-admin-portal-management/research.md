# Technical Research & Decisions: Admin Portal Management

**Feature**: `005-admin-portal-management`  
**Date**: 2026-12-17  
**Author**: Phan Thị Thanh Huyền

---

## 1. Lossless 64-Bit Long & 30-Digit VND Handling

- **Problem**: JavaScript `Number` has only 53 bits of safe integer precision (`Number.MAX_SAFE_INTEGER = 9007199254740991`), whereas Backend Java emits 64-bit `long` IDs/versions/ledger amounts and up to 30-digit `BigDecimal` VND figures, plus typed numeric values inside `technicalSpecifications` (`schema_version: 1`). Standard `JSON.parse()` corrupts large identifiers and amounts silently.
- **Decision**: Build `parseJsonLossless`, `stringifyJsonLossless`, and `ExactJsonNumber` directly inside `src/api/client.js`, paired with `BigInt` formatting helpers (`money`, `formatInteger`, `parsePageParam`) in `adminErrors.js` and `useListState.js`, and configure `QueryClient` structural sharing (`adminLiveApi.test.js`) so exact numeric string tokens and `ExactJsonNumber` instances stay unrounded.

## 2. Optimistic Locking Conflict Resolution (`reconcileThreeWay`)

- **Problem**: When two admins modify the same product, variant, category, brand, or store settings concurrently, the backend rejects the stale `expectedVersion` with HTTP `409`. Naively overwriting or discarding the admin's edits causes data loss.
- **Decision**: Implement `reconcileThreeWay(base, local, server, fields)` in `adminErrors.js`, classifying every field as `autoMerged`, `keptLocal`, `converged`, or `conflicts`. Bind each conflict choice via `makeConflictChoiceToken(revisionKey, conflict)` so if the server advances again before re-submit, stale conflict selections automatically invalidate and prompt re-confirmation.

## 3. Retry-Safe Idempotent Stores (`pendingStockCommands`, `pendingCashOutCommands`)

- **Problem**: React dialogs unmount when closed. If a stock replenishment/correction or points cash-out encounters a network timeout (`status === 0`) or `5xx`, losing the generated `operationId` / `Idempotency-Key` could cause the operator to click submit again with a new key—double-crediting stock or double-paying cash-out.
- **Decision**: Move pending command tracking into module-level external stores using `useSyncExternalStore` (`pendingStockCommands.js`, `pendingCashOutCommands.js`). Unresolved `uncertain` commands survive dialog unmounts for idempotent retry with the same key and purge automatically when `tokens.getGeneration()` changes.

## 4. Production Bundle Isolation (`LiveAdminWorkspace` vs `AdminWorkspace`)

- **Problem**: Early admin UI development built a standalone browser Mock Preview (`AdminWorkspace.jsx` + 18 mock modules). Including mock data and preview fixtures in production bundles increases bundle size and risks confusing live operators.
- **Decision**: `App.jsx` conditionally lazy-imports `LiveAdminWorkspace` vs dev-only `AdminWorkspace` using `!DEV && !VITE_API_URL` fail-closed `AdminBoundary`, keeping `LiveAdminWorkspace-*.js` completely clean of mock catalog bundles in `vite build`.

## 5. Payment Method Integrity in Store Settings & VNPay Cancellation Flow

- **Problem**: Two live financial invariants were uncovered during cross-repo audit:
  1. Saving `LiveSettingsScreen` with only unconfigured `VNPAY` (`integrationAvailable: false`) enabled and `COD` disabled would leave customer checkout with zero active payment methods.
  2. Allowing direct cancel on paid `VNPAY` orders bypassed the required point-refund cancellation workflow (`BE-10`).
- **Decision**: Suppress direct cancel controls in `LiveOrdersScreen` when `payment.method === 'VNPAY'` (directing operators to `/admin/cancellation-requests`), and block save in `LiveSettingsScreen` / `adminErrors.js` whenever zero enabled methods have `integrationAvailable !== false`.
