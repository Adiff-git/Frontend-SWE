# Security & Data Integrity Checklist: Auth Recovery, Security & Admin Routing

**Purpose**: Verify security postures on recovery, PKCE, reauthentication, session isolation, and URL redirect sanitation.  
**Created**: 2026-12-17  
**Feature**: [spec.md](../spec.md)  
**Review Ownership**: Phan Thị Thanh Huyền, Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

- [x] CHK001 `ForgotPasswordScreen` renders a generic non-enumerating confirmation message after `202` response regardless of account existence.
- [x] CHK002 `ResetPasswordScreen` scrubs `?token=` from Router/browser URL immediately and invokes `logout()` after successful password reset.
- [x] CHK003 `identity.js` attaches `{ autoRefresh: false }` on `confirmEmailChallenge`, `reauthenticate`, `createInitialPassword`, `startGoogleAttempt`, and `exchangeGoogleCode`.
- [x] CHK004 `AccountSecurity` invalidates `challengeId` immediately if the destination email is edited, while preserving `googleProof` across invalid OTP attempts.
- [x] CHK005 `getSafeReturnDestination` blocks external origins, protocol-relative URLs, backslashes, path traversal (`/foo/%2e%2e/admin`), auth loop routes, and unauthorized `/admin*` destinations (`allowAdmin: false`).
- [x] CHK006 `tokens.getGeneration()` and `uncertainGeneration` reject cross-session delayed retries (`SESSION_CHANGED`) and ambiguous refresh replays (`SESSION_RECOVERY_REQUIRED`).
