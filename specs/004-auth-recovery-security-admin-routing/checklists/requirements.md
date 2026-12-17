# Requirements Quality Checklist: Auth Recovery, Security & Admin Routing

**Purpose**: Validate completeness, clarity, and testability of `004-auth-recovery-security-admin-routing`.  
**Created**: 2026-12-17  
**Feature**: [spec.md](../spec.md)  
**Review Ownership**: Phan Thị Thanh Huyền, Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

- [x] CHK001 All user stories define clear priorities and independent automated verification scenarios.
- [x] CHK002 Password reset token scrubbing removes `?token=` from URL history on mount without losing submission state.
- [x] CHK003 Google OAuth PKCE callback deduplicates React 18 `<StrictMode>` double mounts and maps `GOOGLE_CONNECTION_CONFLICT` / `GOOGLE_EMAIL_REQUIRED`.
- [x] CHK004 Account deactivation, email change, Google link, and initial password creation enforce explicit confirmation or `recentAuthProof`.
- [x] CHK005 Pure `ROLE_ADMIN` fallback probing (`403 /api/me` -> `200 /api/admin/catalog/products?page=0&size=1`) routes cleanly to `/admin` and displays **"Quản trị"** in storefront navigation.
- [x] CHK006 `SESSION_RECOVERY_REQUIRED` prevents ambiguous refresh loops in `ProtectedRoute` and `GuestRoute`.
