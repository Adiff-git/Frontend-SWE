/**
 * Capability flags pairing the Admin frontend with backend deployment branches:
 * - Default (`main`): `VITE_ADMIN_STORE_SETTINGS_ENABLED` and `VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED`
 *   are unset/false so `/api/admin/store-settings` and `claimableByCode` on create are never sent.
 * - Feature ref (`origin/features/StoreSettings`): enable `VITE_ADMIN_STORE_SETTINGS_ENABLED=true`
 *   (which also implies `claimableByCode` on create unless explicitly disabled/handled separately).
 */
function readEnv(overrideEnv) {
  if (overrideEnv) return overrideEnv;
  if (typeof import.meta !== 'undefined' && import.meta.env) return import.meta.env;
  return globalThis.process?.env || {};
}

export function isStoreSettingsEnabled(overrideEnv) {
  const env = readEnv(overrideEnv);
  return String(env?.VITE_ADMIN_STORE_SETTINGS_ENABLED || '').toLowerCase() === 'true';
}

export function isVoucherCodeClaimEnabled(overrideEnv) {
  const env = readEnv(overrideEnv);
  return (
    String(env?.VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED || '').toLowerCase() === 'true' ||
    isStoreSettingsEnabled(env)
  );
}

export function isLiveStoreSettingsEnabled() {
  return isStoreSettingsEnabled();
}

export function isLiveVoucherCodeClaimEnabled() {
  return isVoucherCodeClaimEnabled();
}
