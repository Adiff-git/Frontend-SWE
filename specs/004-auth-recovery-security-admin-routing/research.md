# Technical Research & Decisions: Auth Recovery, Account Security & Admin Login Routing

**Feature**: `004-auth-recovery-security-admin-routing`  
**Date**: 2026-12-17  
**Author**: Phan Thị Thanh Huyền

---

## 1. Reset Token URL Scrubbing Strategy

- **Context**: Backend password-reset email links route to `/reset-password?token=<rawToken>`. Leaving `?token=` in `window.location` risks exposing the single-use secret via browser history screenshots or third-party analytics/referrers.
- **Decision**: Capture `searchParams.get('token')` into component state on mount inside `ResetPasswordScreen.jsx`, then strip `token` from the Router URL via `navigate(cleanPath, { replace: true })`. If the user arrives without a token or reloads after clearing state, show a clear recovery card linking back to `/forgot-password`.

## 2. React 18 `<StrictMode>` Google OAuth PKCE Exchange Deduplication

- **Context**: In development mode, React 18 `<StrictMode>` double-invokes `useEffect`. Firing `POST /api/auth/google-code-exchanges` twice consumes the single-use authorization code on the first request and displays an error toast from the second request.
- **Decision**: Maintain an in-memory deduplication registry keyed by `(code, mode)` inside `googleFlow.js` (`exchangeOnce`) so double mounts share the same in-flight Promise and settle cleanly.

## 3. Dual-Probe Post-Login Routing for Pure `ROLE_ADMIN` Accounts

- **Context**: Spring Security restricts `GET /api/me` to accounts with customer profile authorities (`MANAGE_USER_PROFILE`), whereas admin endpoints (`GET /api/admin/catalog/products?page=0&size=1`) require `ROLE_ADMIN`. Pure `ROLE_ADMIN` accounts (e.g., seeded without `ROLE_USER`) receive `403` on `/api/me`.
- **Decision**: When `useAuthForm.js` completes `login()` or `Header.jsx` renders navigation controls for an authenticated session whose `/api/me` fails with `403`, probe admin access (`GET /api/admin/catalog/products?page=0&size=1`). If `200`, set `allowAdmin = true` and permit routing to `/admin` via `getSafeReturnDestination(..., { allowAdmin: true })` and render **"Quản trị"** in the header.

## 4. Ambiguous Refresh Protection (`SESSION_RECOVERY_REQUIRED`)

- **Context**: Refresh tokens are single-use rotated credentials (`001`). If `/api/auth/refresh` fails with a network interruption (`status === 0`) or `5xx`, retrying the same refresh token blindly can trigger backend token-reuse detection and revoke all sessions unexpectedly, or trap `ProtectedRoute` / `GuestRoute` in infinite retry loops.
- **Decision**: Record `uncertainGeneration = generation` in `client.js` whenever a refresh outcome is ambiguous. Subsequent calls in that generation reject immediately with `{ code: 'SESSION_RECOVERY_REQUIRED' }`, and both `ProtectedRoute.jsx` and `GuestRoute.jsx` suppress retry buttons and ask the user to sign in again cleanly.

## 5. Single-Use Flags on Reauthentication & Security Confirmations

- **Context**: `createEmailChallenge`, `confirmEmailChallenge`, `reauthenticate`, and `createInitialPassword` mutate sensitive identity state or consume single-use OTP/reauth tokens.
- **Decision**: `src/api/identity.js` wraps sensitive POST mutations with `{ autoRefresh: false }` (`singleUse`), preventing silent blind retries across session expiry boundaries, while `AccountSecurity.jsx` preserves valid `googleProof` across OTP typos and clears `challengeId` immediately if the destination email changes.
