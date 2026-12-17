# Tasks: Auth Recovery, Account Security & Admin Login Routing

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md)  
**Owner**: Phan Thị Thanh Huyền (Frontend)  
**Status**: Completed (Backfilled from implemented commits `d1425db`..`d0a15da`)

---

## Phase 1: API & Session Foundations (`src/api/`, `tokenStore.js`, `navigation.js`)

- [x] **T001** Add `requestPasswordReset`, `resetPassword`, and `deactivateAccount` in `src/api/auth.js` (`auth: false` / `202` / `204`).
- [x] **T002** Implement `src/api/identity.js` (`createEmailChallenge`, `getEmailChallenge`, `confirmEmailChallenge`, `reauthenticate`, `createInitialPassword`, `getGoogleConnection`, `startGoogleAttempt`, `exchangeGoogleCode`) with `singleUse = { autoRefresh: false }`.
- [x] **T003** Implement `generation` epoch tracking in `src/api/tokenStore.js` and `uncertainGeneration` -> `SESSION_RECOVERY_REQUIRED` + `SESSION_CHANGED` guards in `src/api/client.js`.
- [x] **T004** Harden `getSafeReturnDestination` in `src/features/customer/auth/navigation.js` against path traversal, protocol-relative/external URLs, auth redirect loops, and case/percent-encoded `/admin` routes unless `allowAdmin: true`.

---

## Phase 2: Password Recovery & Google OIDC PKCE (`ForgotPasswordScreen`, `ResetPasswordScreen`, `GoogleCallbackPage`)

- [x] **T005** Implement `ForgotPasswordScreen.jsx` on `/forgot-password` with client email validation and generic non-enumerating confirmation banner upon `202`.
- [x] **T006** Implement `ResetPasswordScreen.jsx` on `/reset-password` with immediate URL `?token=` scrubbing, missing/expired token recovery card, password validation, and post-reset `logout()` -> `/login`.
- [x] **T007** Implement `googleFlow.js` (`createPkce`, `exchangeOnce`) and `GoogleCallbackPage.jsx` (`/auth/google/callback`, `/auth/google/error`) with `<StrictMode>` deduplication, explicit `GOOGLE_CONNECTION_CONFLICT` / `GOOGLE_EMAIL_REQUIRED` mapping, and `isLoginCurrent` detached-session guard in `AuthProvider.jsx`.

---

## Phase 3: Account Security, Route Guards & Admin Login Routing

- [x] **T008** Build `AccountSecurity.jsx` for email verification/change (`EMAIL_CHANGE`, discarding challenge if target email changes while keeping valid `googleProof` on OTP typo), Google linking (`CONNECT_GOOGLE`), initial password creation (`INITIAL_PASSWORD`), and modal-confirmed account deactivation (`emphasis="outline"` secondary buttons, disabled when `!hasPassword`).
- [x] **T009** Update `ProtectedRoute.jsx` and `GuestRoute.jsx` to hide retry loops and enforce re-login cleanly on `SESSION_RECOVERY_REQUIRED`.
- [x] **T010** Update `LogoutConfirmationProvider.jsx` to confirm logout actions without conflicting button props (`emphasis="outline"`).
- [x] **T011** Update `useAuthForm.js` and `Header.jsx` so pure `ROLE_ADMIN` accounts (`403 /api/me` + `200 /api/admin/catalog/products?page=0&size=1`) route directly to `/admin` after login and display **"Quản trị"** on storefront navigation.

---

## Phase 4: Verification & Test Suites

- [x] **T012** Verify Node contract/unit suites: `tests/auth.test.js`, `tests/identity.test.js`, `tests/navigation.test.js`, `tests/signupVerify.test.js`.
- [x] **T013** Verify Vitest component flows: `tests/components/AuthFlows.test.jsx` covering Forgot/Reset Password, `AccountSecurity`, `ProtectedRoute`/`GuestRoute` recovery, `<StrictMode>` Google callback, and `GOOGLE_CONNECTION_CONFLICT`.
