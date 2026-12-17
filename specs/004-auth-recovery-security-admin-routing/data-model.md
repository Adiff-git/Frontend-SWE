# Client Data Model & State Entities: Auth Recovery, Security & Admin Routing

**Feature**: `004-auth-recovery-security-admin-routing`  
**Date**: 2026-12-17  

---

## 1. Session Lifecycle & Recovery State (`client.js` & `tokenStore.js`)

```mermaid
stateDiagram-v2
    [*] --> Anonymous : "clear() / no refresh token"
    Anonymous --> Authenticated : "login / confirmRegistration / Google exchange"
    Authenticated --> Refreshing : "401 or expiringSoon (<30s)"
    Refreshing --> Authenticated : "200 new access + rotated refresh"
    Refreshing --> RecoveryRequired : "Network drop (status=0) / 5xx"
    Refreshing --> Anonymous : "401 refresh rejected"
    RecoveryRequired --> Authenticated : "Explicit re-login (nextGeneration)"
    Authenticated --> Anonymous : "logout / account deactivate / tab sync clear"
```

### Fields

| Symbol / Key | Type | Owner Module | Description |
|---|---|---|---|
| `generation` | `number` | `tokenStore.js` | Monotonic session epoch incremented on `clear()` and `nextGeneration()`. Prevents stale `401` callers (`SESSION_CHANGED`) or delayed Google/login calls from overwriting a newer session. |
| `uncertainGeneration` | `number \| null` | `client.js` | Tracks a generation whose `/api/auth/refresh` failed ambiguously (`status === 0`), triggering `SESSION_RECOVERY_REQUIRED` until explicit re-login. |
| `accessToken` | `string \| null` | `tokenStore.js` | In-memory Bearer token parsed from response `Authorization` header. |
| `refreshToken` | `string \| null` | `tokenStore.js` | Persisted in `localStorage` (remember me) or `sessionStorage` (`authTabOnly`). |

---

## 2. Email Challenge & Reauthentication State (`identity.js` & `AccountSecurity.jsx`)

| Entity / DTO | Fields | Constraints / Lifecycle |
|---|---|---|
| `EmailVerificationChallenge` | `id`, `purpose` (`REGISTRATION` \| `EMAIL_CHANGE`), `destination`, `status`, `expiresAt` | Created via `POST /api/me/email-verification-challenges`; editing `destination` in UI immediately invalidates client `challengeId`. |
| `ReauthenticationProof` | `operation` (`EMAIL_CHANGE` \| `CONNECT_GOOGLE` \| `INITIAL_PASSWORD`), `recentAuthProof` | Returned by `POST /api/me/reauthentications` (with password) or Google OIDC exchange (`mode !== 'LOGIN'`); consumed with `{ autoRefresh: false }`. |
| `GoogleConnectionStatus` | `connected`, `email`, `providerSubject` | Fetched from `GET /api/me/google-connection`; drives whether "Link Google" or connected status appears in `AccountSecurity`. |
| `PasswordResetState` | `token` (React state only), `newPassword`, `confirmPassword`, `submitted` | `?token=` stripped from URL upon entering `/reset-password`; cleared and logged out upon `204` success. |

---

## 3. Return URL Safety Contract (`navigation.js`)

| Input Pattern | `allowAdmin` | Output |
|---|---|---|
| `/profile/orders?page=2#details` | `false` | `/profile/orders?page=2#details` |
| `/admin/orders?page=2#top` | `false` | `/` |
| `/admin/orders?page=2#top` | `true` | `/admin/orders?page=2#top` |
| `/login`, `/signup`, `/forgot-password`, `/reset-password?token=...` | `any` | `/` (prevents redirect loop & strips recovery loops) |
| `https://phishing.com`, `//phishing.com`, `/\phishing.com`, `/%2f/evil.com`, `/foo/%2e%2e/admin` | `any` | `/` (open-redirect & traversal rejection) |
