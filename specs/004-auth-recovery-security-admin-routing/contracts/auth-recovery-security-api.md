# API Contracts: Auth Recovery, Account Security & Admin Probe

**Feature**: `004-auth-recovery-security-admin-routing`  
**Base URL**: `VITE_API_URL` (Local default `http://localhost:18081`)  
**Client Modules**: `src/api/auth.js`, `src/api/identity.js`, `src/api/adminCatalog.js`

---

## 1. Password Reset Flow (`src/api/auth.js`)

### 1.1 Request Password Reset
- **Endpoint**: `POST /api/auth/password-reset/request`
- **Auth**: Public (`{ auth: false }`)
- **Request**: `{ "email": "user@example.com" }`
- **Response**: `202 Accepted` (non-enumerating regardless of account existence)

### 1.2 Confirm Password Reset
- **Endpoint**: `POST /api/auth/password-reset`
- **Auth**: Public (`{ auth: false }`)
- **Request**: `{ "token": "<raw-reset-token>", "newPassword": "<password>" }`
- **Response**: `204 No Content` (UI invokes `logout()` and redirects to `/login`)

---

## 2. Account Deactivation (`src/api/auth.js`)

### 2.1 Deactivate Account
- **Endpoint**: `POST /api/auth/account/deactivate`
- **Auth**: Bearer JWT required (`hasPassword === true`)
- **Request**: `{ "currentPassword": "<password>" }`
- **Response**: `204 No Content` (revokes refresh tokens, triggers client logout & session clear)

---

## 3. Identity & Reauthentication Endpoints (`src/api/identity.js`)

All single-use security mutations below pass `{ autoRefresh: false }` unless otherwise noted.

| Method & Path | Purpose | Payload / Options | Expected Status |
|---|---|---|---|
| `POST /api/me/email-verification-challenges` | Start email verification or change | `{ purpose, destination }` (`REGISTRATION` \| `EMAIL_CHANGE`) | `201` / `200` |
| `GET /api/me/email-verification-challenges/{id}` | Poll challenge state | Path param `id` (`encodeURIComponent`) | `200` |
| `POST /api/me/email-verification-challenges/{id}/confirm` | Confirm 6-digit OTP | `{ code, recentAuthProof? }` (`autoRefresh: false`) | `200` |
| `POST /api/me/reauthentications` | Mint reauth proof with local password | `{ operation, password }` (`autoRefresh: false`) | `200` |
| `POST /api/me/password/setup-link` | Request a five-minute link for the verified email | Authenticated, no body, normal refresh | `202` |
| `POST /api/auth/initial-password` | Create the first password while the initiating session remains active | `{ token, newPassword }` (`auth: false`), token from `/set-initial-password#token=...` | `204` revokes all sessions, `422 INITIAL_PASSWORD_LINK_INVALID` for invalid links |
| `GET /api/me/google-connection` | Inspect linked Google status | Authenticated GET | `200` |
| `POST /api/auth/google-login-attempts` | Initiate Google OIDC PKCE login | `{ redirectUri, codeChallenge, ... }` (`auth: false, credentials: 'include'`) | `200` |
| `POST /api/me/google-connection-attempts` | Initiate Google account link | PKCE body (`auth: true, credentials: 'include'`) | `200` |
| `POST /api/me/google-reauthentication-attempts` | Initiate Google reauth proof | PKCE body (`auth: true, credentials: 'include'`) | `200` |
| `POST /api/auth/google-code-exchanges` | Exchange auth code + verifier | `{ code, codeVerifier }` (`auth: mode !== 'LOGIN', autoRefresh: false, withHeaders: true`) | `200` |

---

## 4. Pure `ROLE_ADMIN` Access Probe (`src/features/customer/auth/useAuthForm.js`)

When `POST /api/auth/login` returns `200` + `Authorization: Bearer ...`:
1. Client fetches `GET /api/me`.
2. If `GET /api/me` returns `403 Forbidden`, client probes `GET /api/admin/catalog/products?page=0&size=1`.
3. If probe returns `200 OK`, client sets `allowAdmin = true` and permits routing to `/admin` (while `Header.jsx` displays the **"Quản trị"** link).
