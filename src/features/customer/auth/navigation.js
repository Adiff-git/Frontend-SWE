import { BASE_URL } from '../../../api/client.js';

const AUTH_ROUTES = new Set([
  '/login',
  '/signup',
  '/signup/verify',
  '/register',
  '/register/verify',
  '/forgot-password',
  '/reset-password',
  '/set-initial-password',
  '/login/forget',
  '/login/reset',
  '/auth/google/callback',
  '/auth/google/error',
]);

function hasControlChars(text) {
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if ((code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

let pendingAuthFlash = null;

export function setAuthFlash(kind) {
  pendingAuthFlash = kind ? { kind, at: Date.now() } : null;
}

export function peekAuthFlash() {
  if (!pendingAuthFlash) return null;
  if (Date.now() - pendingAuthFlash.at > 5000) {
    pendingAuthFlash = null;
    return null;
  }
  return pendingAuthFlash.kind;
}

export function clearAuthFlash() {
  pendingAuthFlash = null;
}

export function isLiveAdminEnabled() {
  const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
  return Boolean(
    BASE_URL ||
      (env && !env.DEV && String(env.VITE_ENABLE_MOCK || '').toLowerCase() === 'false'),
  );
}

/**
 * Validates and extracts a safe internal return destination URL.
 * Preserves pathname, search and hash.
 * Rejects external/protocol-relative URLs, backslashes, auth redirect loops, and unavailable Admin routes.
 */
export function getSafeReturnDestination(from, search, options = {}) {
  let candidate = null;

  if (typeof from === 'object' && from !== null) {
    if (typeof from.pathname === 'string' && from.pathname) {
      const s = typeof from.search === 'string' ? from.search : '';
      const h = typeof from.hash === 'string' ? from.hash : '';
      candidate = `${from.pathname}${s}${h}`;
    }
  } else if (typeof from === 'string' && from.length > 0) {
    candidate = from;
  } else if (search) {
    const params = typeof search === 'string' ? new URLSearchParams(search) : search;
    candidate = params.get('redirect');
  }

  if (!candidate || typeof candidate !== 'string') {
    return '/';
  }

  // Reject non-root-relative, protocol-relative '//', backslashes '\', external schemes '://', and control chars
  if (
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    candidate.includes('://') ||
    hasControlChars(candidate)
  ) {
    return '/';
  }

  let parsed;
  try {
    parsed = new URL(candidate, 'https://local.invalid');
  } catch {
    return '/';
  }

  if (parsed.origin !== 'https://local.invalid') {
    return '/';
  }

  if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
    return '/';
  }

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return '/';
  }

  if (
    decodedPathname.startsWith('//') ||
    decodedPathname.includes('\\') ||
    hasControlChars(decodedPathname)
  ) {
    return '/';
  }

  let canonicalDecodedPath;
  try {
    const check = new URL(decodedPathname, 'https://local.invalid');
    if (check.origin !== 'https://local.invalid' || !check.pathname.startsWith('/') || check.pathname.startsWith('//')) {
      return '/';
    }
    canonicalDecodedPath = check.pathname;
  } catch {
    return '/';
  }

  const lowerPath = canonicalDecodedPath.toLowerCase();
  const normalizedLower = lowerPath.length > 1 ? lowerPath.replace(/\/+$/, '') : lowerPath;

  if (AUTH_ROUTES.has(normalizedLower)) {
    return '/';
  }

  const allowAdmin = options.allowAdmin ?? isLiveAdminEnabled();
  if (!allowAdmin && (normalizedLower === '/admin' || normalizedLower.startsWith('/admin/'))) {
    return '/';
  }

  const finalUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  if (
    !finalUrl.startsWith('/') ||
    finalUrl.startsWith('//') ||
    finalUrl.includes('\\') ||
    hasControlChars(finalUrl)
  ) {
    return '/';
  }

  return finalUrl;
}
