// Access token: memory only (gone on reload, short-lived: <= 15 min).
// Refresh token: localStorage when remembered, otherwise sessionStorage for this tab.
let accessToken = null;
let accessExpiresAt = null;
let currentGeneration = 1;
const KEY = 'refreshToken';
const TAB_ONLY = 'authTabOnly';
const tabScoped = () => Boolean(globalThis.sessionStorage?.getItem(KEY) || globalThis.sessionStorage?.getItem(TAB_ONLY));
const currentStorage = () => tabScoped() ? globalThis.sessionStorage : globalThis.localStorage;
let deadline = null;
let sessionMarker = null;

export const tokens = {
  getGeneration: () => currentGeneration,
  nextGeneration: () => {
    currentGeneration += 1;
    return currentGeneration;
  },
  getDeadline: () => deadline,
  setDeadline: (value) => { deadline = value || null; },
  getSessionMarker: () => sessionMarker || currentStorage()?.getItem('authSessionMarker'),
  setSessionMarker: (value, remember = tokens.isRemembered()) => {
    sessionMarker = value;
    const target = remember ? globalThis.localStorage : globalThis.sessionStorage;
    target?.setItem('authSessionMarker', value);
    if (remember) globalThis.sessionStorage?.removeItem('authSessionMarker');
  },
  syncExternal: () => { accessToken = null; accessExpiresAt = null; sessionMarker = null; currentGeneration += 1; },
  getAccess: () => accessToken,
  setAccess: (t) => {
    accessToken = t || null;
    if (!accessToken) accessExpiresAt = null;
  },
  getAccessExpiresAt: () => accessExpiresAt,
  setAccessExpiresAt: (ts) => {
    accessExpiresAt = Number.isFinite(ts) ? ts : null;
  },
  isAccessExpiringSoon: (skewMs = 30_000) =>
    accessExpiresAt !== null && Date.now() + skewMs >= accessExpiresAt,
  getRefresh: () => currentStorage()?.getItem(KEY) ?? null,
  isRemembered: () => !tabScoped() && Boolean(globalThis.localStorage?.getItem(KEY)),
  setRefresh: (t, remember = !tabScoped()) => {
    // A tab-local session must never fall back to another account on logout.
    if (remember) {
      globalThis.sessionStorage?.removeItem(TAB_ONLY);
      globalThis.sessionStorage?.removeItem(KEY);
    } else {
      globalThis.sessionStorage?.setItem(TAB_ONLY, '1');
    }
    const storage = remember ? globalThis.localStorage : globalThis.sessionStorage;
    if (t) storage?.setItem(KEY, t);
    else storage?.removeItem(KEY);
  },
  hasSession: () => Boolean(tokens.getRefresh()),
  clear() {
    currentGeneration += 1;
    accessToken = null;
    accessExpiresAt = null;
    deadline = null;
    sessionMarker = null;
    const storage = currentStorage();
    if (tabScoped() && globalThis.localStorage?.getItem(KEY)) {
      globalThis.sessionStorage?.setItem(TAB_ONLY, '1');
    } else {
      globalThis.sessionStorage?.removeItem(TAB_ONLY);
    }
    storage?.removeItem('authSessionMarker');
    storage?.removeItem(KEY);
    globalThis.sessionStorage?.removeItem('googleFlow');
  },
};
