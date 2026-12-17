# Implementation Plan: Auth Recovery, Account Security & Admin Login Routing

**Branch**: `004-auth-recovery-security-admin-routing` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)  
**Owner**: Phan Thị Thanh Huyền (Frontend) | **Reviewer**: Nguyễn Công Kiên, Nguyễn Hoàng Gia

---

## Summary

Extend the baseline customer authentication foundation (`001-auth-user-profile-management`) to cover full password recovery (`/forgot-password`, `/reset-password`), Google OIDC PKCE callback hardening (`GoogleCallbackPage.jsx`, `googleFlow.js`), reauthentication-guarded account security (`AccountSecurity.jsx`, `src/api/identity.js`), session-generation recovery guards (`ProtectedRoute.jsx`, `GuestRoute.jsx`, `client.js`), confirmation-wrapped logout (`LogoutConfirmationProvider.jsx`), and safe post-login routing for pure `ROLE_ADMIN` users (`useAuthForm.js`, `navigation.js`, `Header.jsx`).

---

## Technical Context

- **Language / Framework**: React 18, React Router v6, Vite (`Frontend-SWE`)
- **State & Storage**: `AuthProvider` Context, `tokenStore` (`localStorage` + `sessionStorage` + `authTabOnly`), in-memory React state for sensitive URL secrets (`resetToken`), in-flight Promise cache (`googleFlow.js`)
- **Testing Stack**: Node.js built-in test runner (`node --test`: `tests/auth.test.js`, `tests/identity.test.js`, `tests/navigation.test.js`) + Vitest + React Testing Library (`tests/components/AuthFlows.test.jsx`)
- **Backend Integration**: Spring Boot 3 (`/api/auth/password-reset*`, `/api/auth/account/deactivate`, `/api/auth/google-*`, `/api/me/email-verification-challenges*`, `/api/me/reauthentications`, `/api/me/password`, `/api/me/google-connection*`, `/api/admin/catalog/products?page=0&size=1`)

---

## Constitution Check

Check against [Frontend-SWE Constitution](../../.specify/memory/constitution.md):

| Principle | Compliance | Verification |
|---|---|---|
| **I. Security & Token Integrity** | Pass | Reset tokens scrubbed from URL immediately; access tokens never persisted cleanly across ambiguous refresh failures (`SESSION_RECOVERY_REQUIRED`); single-use `reauthentications` skip `autoRefresh` (`singleUse = { autoRefresh: false }`). |
| **II. Separation of Concerns** | Pass | Wire contracts live in `src/api/auth.js` & `src/api/identity.js`; PKCE/deduplication & safe redirects live in `googleFlow.js` & `navigation.js`; UI rendering stays in `ForgotPasswordScreen`, `ResetPasswordScreen`, `AccountSecurity`. |
| **III. Test-First / Automated Verification** | Pass | Covered by automated Vitest + Node test suites (`AuthFlows.test.jsx`, `identity.test.js`, `navigation.test.js`). |
| **IV. Backend Compatibility & Error Fidelity** | Pass | Preserves non-enumerating `202` semantics on password reset requests; maps `GOOGLE_CONNECTION_CONFLICT`, `GOOGLE_EMAIL_REQUIRED`, `SESSION_RECOVERY_REQUIRED`, `EMAIL_VERIFICATION_REQUIRED`, and validation `fieldErrors[]`. |

---

## Project Structure (Implemented Paths in `Frontend-SWE`)

```text
Frontend-SWE/
├── src/
│   ├── App.jsx                                  # Routes: /forgot-password, /reset-password, /auth/google/callback, /profile/account, /admin/*
│   ├── api/
│   │   ├── client.js                            # Session generation tracking, single-flight refresh, SESSION_RECOVERY_REQUIRED lock
│   │   ├── auth.js                              # requestPasswordReset, resetPassword, deactivateAccount, login, logout
│   │   ├── identity.js                          # Email challenges, reauthentications, initial password, Google link/attempt/exchange
│   │   └── tokenStore.js                        # Token generation tracking, session marker, tab-only vs remember storage
│   ├── components/
│   │   ├── GuestRoute.jsx                       # Auth/recovery guard for /login, /signup, /forgot-password, /reset-password
│   │   ├── ProtectedRoute.jsx                   # Auth/recovery guard for /profile/*, /cart, /checkout
│   │   └── Header.jsx                           # Customer/Admin header actions (shows "Quản trị" when pure admin probe passes)
│   └── features/customer/
│       ├── auth/
│       │   ├── AuthProvider.jsx                 # Session context, logout, session replacement & delayed reset handling
│       │   ├── useAuthForm.js                   # Login orchestration + 403 /api/me -> Admin probe fallback routing
│       │   ├── ForgotPasswordScreen.jsx         # Email validation & 202 non-enumerating confirmation UI
│       │   ├── ResetPasswordScreen.jsx          # Token scrubbing, password policy validation, reset + post-reset logout
│       │   ├── googleFlow.js                    # PKCE helper & StrictMode exchange deduplication
│       │   ├── navigation.js                    # getSafeReturnDestination with allowAdmin & traversal defenses
│       │   └── useSignupVerify.js               # Pending verification expiry -> invalidated recovery state
│       └── account/
│           ├── AccountSecurity.jsx              # Email verify/change, reauth modal, Google link, initial password, deactivation dialog
│           └── LogoutConfirmationProvider.jsx   # Shared confirmation dialog context for logout
├── src/pages/Auth/
│   └── GoogleCallbackPage.jsx                   # OAuth callback handling + error code mapping
└── tests/
    ├── auth.test.js
    ├── identity.test.js
    ├── navigation.test.js
    └── components/AuthFlows.test.jsx
```

---

## Complexity Tracking

No constitution violations. All security guards (`generation`, `uncertainGeneration`, PKCE deduplication, path normalization) reuse existing shared client modules (`client.js`, `tokenStore.js`, `navigation.js`) without introducing external state libraries.
