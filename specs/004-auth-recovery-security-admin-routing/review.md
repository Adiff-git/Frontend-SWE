# Spec Kit Implementation Review: Auth Recovery, Security & Admin Login Routing

**Feature**: `004-auth-recovery-security-admin-routing`  
**Audit Date**: 2026-12-17  
**Reviewed Against**: `Frontend-SWE` source & tests + `Backend-SWE` `main` (`61daa0c`) + `docs-SWE/PA5`  
**Auditors**: Phan Thị Thanh Huyền (Author), Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

## 1. Purpose

This document records the post-implementation audit reconciling the retrospectively authored `004-auth-recovery-security-admin-routing` specification with the actual integrated codebase and PA5 functional test cases (`FG-01`).

---

## 2. Spec-to-Code Compliance Matrix

| Requirement / Story | Implemented Location | Test Verification | Status |
|---|---|---|---|
| **US1: Forgot & Reset Password (`UC-005`)** | `ForgotPasswordScreen.jsx`, `ResetPasswordScreen.jsx`, `src/api/auth.js` | `AuthFlows.test.jsx` (token scrub, missing token, 202 non-enum, 204 logout), `identity.test.js`, PA5 `TC-AUTH-08` | **PASS** |
| **US2: Google OIDC PKCE & `<StrictMode>` (`UC-007`)** | `GoogleCallbackPage.jsx`, `googleFlow.js`, `src/api/identity.js`, `AuthProvider.jsx` | `AuthFlows.test.jsx` (`StrictMode` deduplication, `GOOGLE_CONNECTION_CONFLICT`, `GOOGLE_EMAIL_REQUIRED`), PA5 `TC-AUTH-09` | **PASS** |
| **US3: Email Change / Deactivation / Reauth (`UC-004`, `UC-011`)** | `AccountSecurity.jsx`, `src/api/identity.js`, `src/api/auth.js` | `AuthFlows.test.jsx` (discard challenge on email edit, outline confirm modal, disable deactivation without password), `identity.test.js`, PA5 `TC-AUTH-10`, `TC-AUTH-11` | **PASS** |
| **US4: Pure Admin Routing, Recovery & Logout Confirm** | `useAuthForm.js`, `navigation.js`, `Header.jsx`, `ProtectedRoute.jsx`, `GuestRoute.jsx`, `LogoutConfirmationProvider.jsx`, `client.js` | `navigation.test.js`, `identity.test.js` (`SESSION_RECOVERY_REQUIRED`, `SESSION_CHANGED`), `AuthFlows.test.jsx`, PA5 `TC-AUTH-12` | **PASS** |

---

## 3. Identified Backend Misalignments Tracked in PA5

Audit across `Frontend-SWE` and `Backend-SWE` identified three backend discrepancies recorded in `ADMIN_GUIDE.md` (§7.2) and `docs-SWE/PA5/Test Cases/FG-01-Auth-Account-Test-Report.md` (`BUG-001`..`BUG-004`):

1. **Google OAuth default CORS & redirect URI mismatch (`BE-12` / `BUG-001`)**: Backend `IdentitySecurityConfiguration.java` and `application-local.properties` default to `http://localhost:3000` and `/auth/success` rather than `http://localhost:5173` and `/auth/google/callback`.
2. **Password reset check on unverified/Google-only accounts (`BE-13` / `BUG-002`)**: `PasswordResetTokenService.java` does not check `emailVerifiedAt == null` or `password == null`.
3. **Pure `ROLE_ADMIN` `GET /api/me` returning `403`**: Resolved cleanly on the frontend via admin probe fallback in `useAuthForm.js` and `Header.jsx` (`TC-AUTH-12` pass); backend operational note documented in `BUG-004` / `ADMIN_GUIDE.md` §7.2.

---

## 4. Sign-off

- All frontend unit & component suites covering `004` (`auth.test.js`, `identity.test.js`, `navigation.test.js`, `signupVerify.test.js`, `AuthFlows.test.jsx`) pass with zero failures.
- Manual functional test cases (`TC-AUTH-08` through `TC-AUTH-12`) added and verified in PA5 `FG-01-Auth-Account-Test-Report.md`.
