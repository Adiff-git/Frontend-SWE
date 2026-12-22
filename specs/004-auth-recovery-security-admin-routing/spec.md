# Feature Specification: Auth Recovery, Account Security & Admin Login Routing

**Feature Branch**: `004-auth-recovery-security-admin-routing`  
**Created**: 2026-12-17  
**Status**: Implemented (Retrospective Spec Kit Documentation)  
**Owner**: Phan Thị Thanh Huyền (Frontend), Trịnh Văn Thành (Backend Integration)  
**Extends**: [001-auth-user-profile-management](../001-auth-user-profile-management/spec.md)  
**Input**: Post-`001` frontend authentication extensions implemented across `/forgot-password`, `/reset-password`, `/auth/google/callback`, `/profile/account` (`AccountSecurity`), `ProtectedRoute`, `GuestRoute`, `AuthProvider`, `useAuthForm`, and `Header`.

---

## 1. User Scenarios & Testing *(mandatory)*

### User Story 1 - Self-Service Forgot & Reset Password (Priority: P1)

As a customer who forgot their password, I want to request a password reset email and set a new password via the token link so that I can regain access to my account securely without leaking account existence.

**Why this priority**: Core recovery path (`UC-005`) required so users do not get permanently locked out.

**Independent Test**: Render `ForgotPasswordScreen` (`/forgot-password`) and `ResetPasswordScreen` (`/reset-password?token=...`), submit email and reset form against mocked/live `/api/auth/password-reset/request` (`202`) and `/api/auth/password-reset` (`204`).

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor on `/forgot-password`, **When** they enter a valid email and submit, **Then** the UI calls `POST /api/auth/password-reset/request`, returns `202`, and displays a generic non-enumerating confirmation message without revealing whether the email exists.
2. **Given** a user opens `/reset-password?token=<rawToken>`, **When** the component mounts, **Then** `ResetPasswordScreen` preserves the token in component state and scrubs `?token=` from `window.location` / Router location history via `replace: true` so the secret token does not linger in the URL bar or referrer.
3. **Given** a missing or blank token on `/reset-password`, **When** the screen renders, **Then** it displays an invalid/expired token recovery state with a direct link to request a new reset link (`/forgot-password`).
4. **Given** a valid reset token and matching valid new password, **When** `POST /api/auth/password-reset` succeeds (`204`), **Then** the client invokes `logout()` to purge any stale local session and navigates to `/login`.

---

### User Story 2 - Google OIDC PKCE Login, Connection Conflict & StrictMode Safety (Priority: P1)

As a customer signing in or linking an existing account with Google, I want the OAuth PKCE callback exchange to execute exactly once, keep login/link intents distinct, and surface clear errors for missing email or conflicting Google bindings.

**Why this priority**: Prevents broken OAuth logins in React 18 `<StrictMode>` (`double-mount` double-exchange error) and protects account linking integrity (`UC-007`).

**Independent Test**: Render `GoogleCallbackPage` in React `<StrictMode>` with PKCE session state and verify `POST /api/auth/google-code-exchanges` is called once; test error mapping for `GOOGLE_CONNECTION_CONFLICT` and `GOOGLE_EMAIL_REQUIRED`.

**Acceptance Scenarios**:

1. **Given** the user is redirected back to `/auth/google/callback?code=...&state=...`, **When** React `<StrictMode>` mounts `GoogleCallbackPage` twice, **Then** `googleFlow.js` (`exchangeOnce`) deduplicates in-flight exchange promises by callback key so `/api/auth/google-code-exchanges` is invoked at most once.
2. **Given** the backend returns `GOOGLE_CONNECTION_CONFLICT` or `GOOGLE_EMAIL_REQUIRED`, **When** the callback page handles the error, **Then** it maps the backend error code to an explicit localized message and returns the user safely without leaving half-authenticated state.
3. **Given** the user logs out before an asynchronous Google `LOGIN` exchange completes, **When** the exchange resolves, **Then** `AuthProvider` detects generation/session mismatch (`isLoginCurrent`) and discards the stale detached session.

---

### User Story 3 - Reauthentication-Protected Security Actions (Email Change, Google Link, Initial Password, Deactivation) (Priority: P1)

As an authenticated customer in `/profile/account`, I want sensitive identity mutations—verifying/changing email, linking Google, setting an initial local password for Google-only accounts, and deactivating my account—to enforce recent reauthentication proofs and confirmation dialogs.

**Why this priority**: Prevents unauthorized account takeover (`UC-011`, `UC-004`) if a browser session is temporarily left unattended.

**Independent Test**: Render `AccountSecurity` with mocked `identity.js` and `auth.js` calls; test local-password vs Google-only capabilities, `EMAIL_CHANGE` OTP challenge reset when recipient changes, and account deactivation confirmation modal.

**Acceptance Scenarios**:

1. **Given** a signed-in user in `AccountSecurity` initiating `EMAIL_CHANGE`, **When** the user alters the target email address before confirming the OTP, **Then** the pending `challengeId` is invalidated/discarded so an OTP for the old recipient cannot be confirmed against the new recipient.
2. **Given** a user submits an invalid OTP during Google-assisted verification/email confirmation, **When** the confirm call fails, **Then** an already-obtained `googleProof` / `recentAuthProof` is preserved for retry within its validity window instead of forcing a full OAuth restart.
3. **Given** a passwordless account (`hasLocalPassword === false`), **When** `AccountSecurity` renders, **Then** it offers initial password creation through a verified email link and disables/guards password-only account deactivation.
4. **Given** a user with a local password clicks **"Deactivate Account"**, **When** they confirm inside the deactivation modal dialog (`POST /api/auth/account/deactivate`), **Then** secondary cancel buttons render with `emphasis="outline"`, deactivation executes with current-password confirmation, local tokens clear across tabs, and the user is logged out.

---

### User Story 4 - Shared Admin Login Routing, Session Recovery & Logout Confirmation (Priority: P1)

As a `ROLE_ADMIN` user (including a pure `ROLE_ADMIN` account lacking `ROLE_USER`) or customer experiencing an interrupted token refresh, I want `/login` to route admins cleanly to `/admin`, `ProtectedRoute`/`GuestRoute` to enforce `SESSION_RECOVERY_REQUIRED`, and logouts to ask for confirmation cleanly.

**Why this priority**: Fixes login dead-ends for pure `ROLE_ADMIN` accounts (where `GET /api/me` legitimately returns `403`) and prevents silent token-replay states during network blips.

**Independent Test**: Simulate `useAuthForm` login when `GET /api/me` returns `403` and `GET /api/admin/catalog/products?page=0&size=1` returns `200`; simulate `SESSION_RECOVERY_REQUIRED` in `ProtectedRoute` and `GuestRoute`; verify `LogoutConfirmationProvider` dialog markup.

**Acceptance Scenarios**:

1. **Given** a pure `ROLE_ADMIN` account signs in at `/login`, **When** `GET /api/me` returns `403` (no customer profile permission) while `GET /api/admin/catalog/products?page=0&size=1` returns `200`, **Then** `useAuthForm.js` grants `allowAdmin = true` and routes the admin directly into `/admin` instead of trapping them on the storefront error view.
2. **Given** `Header.jsx` renders on storefront pages for an authenticated pure admin (`403 /api/me`, `adminProbe === true`), **When** the header displays account controls, **Then** it shows the **"Quản trị"** link instead of a generic *"Thử lại"* error state.
3. **Given** a background token rotation encountered a network drop (`status === 0`) setting `SESSION_RECOVERY_REQUIRED`, **When** `ProtectedRoute` or `GuestRoute` evaluates navigation, **Then** both hide ambiguous "Retry" loops and prompt/require explicit re-login to establish a fresh session generation.
4. **Given** the user clicks logout from customer or admin layout, **When** `LogoutConfirmationProvider` opens its modal, **Then** it requests explicit confirmation (`emphasis="outline"` secondary action) and logs out via `POST /api/auth/logout` cleanly before returning to storefront/login.

---

### Edge Cases

- What if `getSafeReturnDestination` receives encoded path traversal (`/foo/%2e%2e/admin`), uppercase `/Admin`, external URLs (`https://phishing.com`, `//evil.com`), or auth loop routes (`/forgot-password`, `/reset-password?token=...`)? -> Normalized decoding blocks traversal, rejects external redirects, loops auth paths back to `/`, and blocks `/admin*` unless `allowAdmin: true`.
- What if a new user session logs in while an old `401` request or refresh flight from the previous session is still pending? -> `tokens.getGeneration()` increments on `clear()` / `nextGeneration()`, causing stale requests to reject with `SESSION_CHANGED` and preventing token cross-contamination.
- What if `pending` registration challenge expires before resend? -> `useSignupVerify.js` transitions to an explicit `invalidated` recovery state prompting re-registration.

---

## 2. Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide `/forgot-password` (`ForgotPasswordScreen.jsx`) and `/reset-password` (`ResetPasswordScreen.jsx`) mapped to `POST /api/auth/password-reset/request` (`202`) and `POST /api/auth/password-reset` (`204`).
- **FR-002**: `ResetPasswordScreen` MUST scrub `token` from the browser URL query string immediately on read while preserving it in React state, and log out any active local session after a successful reset.
- **FR-003**: `GoogleCallbackPage` + `googleFlow.js` MUST deduplicate PKCE code exchange calls under React `<StrictMode>` and map `GOOGLE_CONNECTION_CONFLICT` and `GOOGLE_EMAIL_REQUIRED` explicitly.
- **FR-004**: `AccountSecurity.jsx` + `src/api/identity.js` MUST enforce reauthentication proofs (`POST /api/me/reauthentications` or `/api/me/google-reauthentication-attempts`) for `EMAIL_CHANGE` and `CONNECT_GOOGLE`. First password setup uses `POST /api/me/password/setup-link` and public `POST /api/auth/initial-password`.
- **FR-005**: `AccountSecurity.jsx` MUST provide a confirmation dialog for account deactivation (`POST /api/auth/account/deactivate` with `currentPassword`), disabled for accounts without a local password.
- **FR-006**: `AuthProvider`, `useAuthForm`, `ProtectedRoute`, `GuestRoute`, and `navigation.js` MUST support dual-probe admin routing (`GET /api/me` + `GET /api/admin/catalog/products?page=0&size=1`), `SESSION_RECOVERY_REQUIRED` handling, and safe redirect sanitization (`allowAdmin` gated).
- **FR-007**: `LogoutConfirmationProvider` MUST wrap shared customer and admin logouts with an accessible confirmation dialog without conflicting props (`variant` omitted in favor of `emphasis="outline"`).

### Key Entities & State Modules

- **Session Generation & Recovery (`src/api/client.js`, `src/api/tokenStore.js`)**: `generation` monotonic counter, `uncertainGeneration` lock raising `SESSION_RECOVERY_REQUIRED`, `SESSION_CHANGED` guard.
- **Email Challenge & Reauth Proof (`src/api/identity.js`)**: `purpose` (`REGISTRATION`, `EMAIL_CHANGE`), `operation` (`EMAIL_CHANGE`, `CONNECT_GOOGLE`), `recentAuthProof`.
- **Navigation Return Guard (`src/features/customer/auth/navigation.js`)**: `getSafeReturnDestination(locationOrPath, search, { allowAdmin })`.

---

## 3. Success Criteria *(mandatory)*

- **SC-001**: All recovery, Google PKCE, security reauthentication, session recovery, and admin routing unit/component tests pass cleanly in Vitest (`tests/components/AuthFlows.test.jsx`) and Node test runner (`tests/identity.test.js`, `tests/navigation.test.js`, `tests/auth.test.js`).
- **SC-002**: Pure `ROLE_ADMIN` login flows directly to `/admin` without `403 /api/me` deadlock, verified both in unit tests and live/smoke test cases (`TC-AUTH-12`).
- **SC-003**: Zero raw reset tokens remain in browser history after `/reset-password` mount, and zero double `POST /api/auth/google-code-exchanges` calls fire under `<StrictMode>`.
