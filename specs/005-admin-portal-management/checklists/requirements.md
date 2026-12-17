# Requirements Quality Checklist: Admin Portal Management

**Purpose**: Validate completeness, precision, resiliency, and testability of `005-admin-portal-management`.  
**Created**: 2026-12-17  
**Feature**: [spec.md](../spec.md)  
**Review Ownership**: Phan Thị Thanh Huyền, Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

- [x] CHK001 Live Admin (`LiveAdminWorkspace`) cleanly lazy-loads in production builds without bundling Mock Preview modules (`AdminWorkspace`).
- [x] CHK002 Pure `ROLE_ADMIN` accounts (`403 /api/me` + `200 /api/admin/catalog/products?page=0&size=1`) access all live admin screens cleanly.
- [x] CHK003 Lossless wire serialization (`parseJsonLossless`, `stringifyJsonLossless`, `ExactJsonNumber`) preserves 64-bit longs, versions, and 30-digit VND amounts.
- [x] CHK004 Concurrent edits across Product, Variant, Category, Brand, and Store Settings reconcile `409` conflicts via `reconcileThreeWay` + bound tokens.
- [x] CHK005 Inventory stock mutations and customer points cash-outs retain `operationId` / `Idempotency-Key` in external stores (`pendingStockCommands`, `pendingCashOutCommands`) across unmounts and session resets.
- [x] CHK006 Store Settings blocks saving when no `integrationAvailable !== false` payment method remains enabled.
- [x] CHK007 De-scoped/pending features (`UC-038` CSV Import placeholder vs dropped `UC-050` Review Moderation) match PA4 Use-Case Model and PA5 Test Plan scope.
