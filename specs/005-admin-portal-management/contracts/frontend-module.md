# Contract: Admin Portal Frontend Module (`src/features/admin/`)

All live administrative screens, URL filter hooks, domain validation, and resilient idempotent mutation stores are owned by `src/features/admin/`.

---

## 1. Error, Formatting & Concurrency Module (`src/features/admin/adminErrors.js`)

- `formatAdminError(error)`: Normalizes `ApiError` into `{ message, code, details[], isStale }` across catalog, inventory reservation floors, order rules, vouchers, store settings, and RFC 7807 `ProblemDetail`.
- `money(value)` / `formatInteger(value)`: Lossless `BigInt`-backed `vi-VN` formatting supporting `ExactJsonNumber` and >53-bit integer strings.
- `reconcileThreeWay(base, local, server, fields)`: Returns `{ autoMerged, keptLocal, converged, conflicts, nextDraft }`.
- `makeConflictChoiceToken(revisionKey, conflict)` / `getBoundConflictChoice(...)`: Invalidates stale conflict selections if server revisions change before saving.
- `specDocumentToRows` / `rowsToSpecDocument`, `optionsMapToRows` / `rowsToOptionsMap`, `dateInputToUtcStart`, `localDatetimeInputToIso`, `buildVoucherPatchPayload`, `validateStoreSettingsDraft`.

---

## 2. URL Filter & Pagination Hook (`src/features/admin/useListState.js`)

- `useListState({ maxOffset })`: Syncs list filters/sorting/paging with `useSearchParams({ replace: true })`; restricts `size` to `[10, 25, 50]`; clears `page` when non-page filter inputs change.
- `parsePageParam(raw, { size, maxOffset, maxPage })`: Uses `BigInt` multiplication to reject overflow offsets (`(page - 1n) * BigInt(size) > BigInt(maxOffset)`).
- `useUrlSyncedInput(urlValue, onCommit, { delay = 300, navigationKey })`: Debounces search typing while keeping URL Back/Forward resets in sync.

---

## 3. External Idempotency Stores (`useSyncExternalStore`)

| Store Module | Key | Protected Operations | Session Isolation |
|---|---|---|---|
| `pendingStockCommands.js` | `variantId` | `replenishAdminInventory`, `correctAdminInventory` | Clears automatically when `tokens.getGeneration()` changes; blocks overlapping commands while `inflight` or `uncertain`. |
| `pendingCashOutCommands.js` | `userId` | `cashOutAdminCustomerPoints` (`Idempotency-Key`) | Persists across modal unmount/network drop for safe retry; clears cleanly on generation change. |

---

## 4. Feature Flags (`src/features/admin/live/liveCapabilities.js`)

- `storeSettings`: Controls `/admin/settings` sidebar visibility & requests (defaults enabled on `main` unless `VITE_ADMIN_STORE_SETTINGS_ENABLED=false`).
- `voucherClaimableByCode`: Controls `claimableByCode` toggle on voucher create/edit forms.
