/**
 * Capability flags pairing the Admin frontend with backend deployment branches:
 * - Default (`main`, post PR #40): Store Settings (`/api/admin/store-settings`) and Voucher
 *   `claimableByCode` are enabled by default because Backend `main` ships both.
 * - Legacy fallback: explicitly set `VITE_ADMIN_STORE_SETTINGS_ENABLED=false` or
 *   `VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED=false` to disable them against older backend builds.
 */
function readEnv(overrideEnv) {
  if (overrideEnv) return overrideEnv;
  if (typeof import.meta !== 'undefined' && import.meta.env) return import.meta.env;
  return globalThis.process?.env || {};
}

export function isStoreSettingsEnabled(overrideEnv) {
  const env = readEnv(overrideEnv);
  const raw = String(env?.VITE_ADMIN_STORE_SETTINGS_ENABLED ?? '').trim().toLowerCase();
  if (raw === 'false' || raw === '0') return false;
  return true;
}

export function isVoucherCodeClaimEnabled(overrideEnv) {
  const env = readEnv(overrideEnv);
  const raw = String(env?.VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED ?? '').trim().toLowerCase();
  if (raw === 'false' || raw === '0') return false;
  if (raw === 'true' || raw === '1') return true;
  return isStoreSettingsEnabled(env);
}

export function isLiveStoreSettingsEnabled() {
  return isStoreSettingsEnabled();
}

export function isLiveVoucherCodeClaimEnabled() {
  return isVoucherCodeClaimEnabled();
}
