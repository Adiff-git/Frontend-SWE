# Quickstart & Verification Guide: Auth Recovery, Security & Admin Routing

**Feature**: `004-auth-recovery-security-admin-routing`  
**Date**: 2026-12-17  

---

## 1. Automated Verification (No Backend Required)

From `Frontend-SWE`:

```powershell
# Run Node unit & contract tests (includes auth.test.js, identity.test.js, navigation.test.js)
node --test tests/*.test.js

# Run Vitest component suites (includes tests/components/AuthFlows.test.jsx)
npx vitest run tests/components/AuthFlows.test.jsx

# Run full frontend test suite + lint + build
npm test
npm run lint
npm run build
```

---

## 2. Live Full-Stack Walkthrough Scenarios

Prerequisites: Backend Docker stack (`postgres`, `mailpit` on `:8025`, `backend` on `:18081`) and Frontend Vite dev server (`npm run dev:api` on `:5173`).

### Scenario A: Forgot & Reset Password (`/forgot-password` -> `/reset-password`)
1. Open `http://localhost:5173/forgot-password`.
2. Enter a registered customer email (or an unregistered email) and submit. Observe non-enumerating confirmation banner (`POST /api/auth/password-reset/request` -> `202`).
3. Open Mailpit (`http://localhost:8025`) to inspect the reset link token.
4. Navigate to `/reset-password?token=<rawToken>`. Observe the URL bar immediately scrubs `?token=`.
5. Submit matching valid new password (`POST /api/auth/password-reset` -> `204`). Confirm redirect to `/login` and login with the new password.

### Scenario B: Account Deactivation (`POST /api/auth/account/deactivate`)
1. Log in as a customer with a local password (`hasPassword === true`) and open `/profile/account`.
2. Scroll to Account Deactivation, open the confirmation modal, enter `currentPassword`, and confirm (`204`).
3. Observe session tokens clear immediately, redirecting out of protected routes.

### Scenario C: Pure `ROLE_ADMIN` Shared Login Routing (`/login` -> `/admin`)
1. Log out of customer accounts, open `http://localhost:5173/login`, and sign in with pure admin credentials (`e2e_pure_admin`).
2. Observe DevTools Network: `POST /api/auth/login` returns `200`, `GET /api/me` returns `403`, immediately followed by `GET /api/admin/catalog/products?page=0&size=1` returning `200`.
3. Confirm browser navigates directly to `/admin`, and clicking **"Xem cửa hàng"** keeps **"Quản trị"** visible in the customer header.
