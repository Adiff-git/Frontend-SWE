# Quickstart & Verification Guide: Admin Portal Management

**Feature**: `005-admin-portal-management`  
**Date**: 2026-12-17

---

## 1. Automated Verification (Frontend)

From `Frontend-SWE`:

```powershell
# Run Node unit & wire-contract suites (adminLiveApi, adminCatalog, adminOperations, navigation)
node --test tests/adminLiveApi.test.js tests/adminCatalog.test.js tests/adminOperations.test.js tests/navigation.test.js

# Run Vitest Admin UI edge-case tests
npx vitest run tests/components/AdminFixes.test.jsx

# Run full suite + lint + production bundle check
npm test
npm run lint
npm run build
```

---

## 2. Starting Live Admin Workspace Locally

1. Ensure `Backend-SWE` stack is running cleanly (`postgres`, `mailpit`, `localstack`, `image-storage`, `backend` on `:18081`).
2. Ensure `Frontend-SWE/.env.local` has:
   ```dotenv
   VITE_API_URL=http://localhost:18081
   VITE_ENABLE_MOCK=false
   ```
3. Launch Vite in API mode:
   ```powershell
   npm run dev:api
   ```
4. Sign in at `http://localhost:5173/login` as an admin user (`ROLE_ADMIN`) and navigate to `/admin/products`.

---

## 3. Production Preview Bundle Check

```powershell
npm run build
npm run preview -- --port 4173
```

Confirm browser loads `LiveAdminWorkspace-*.js` without bundling Mock Preview workspace modules.
