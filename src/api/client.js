import { tokens } from './tokenStore.js';

export const BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || (globalThis.process?.env?.VITE_API_URL);

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 = network failure (no response)
    this.data = data;
    this.code = data?.code;
    this.fieldErrors = data?.fieldErrors ?? {}; // { fieldName: ['message', ...] } for forms
    this.violations = Array.isArray(data?.violations) ? data.violations : [];
  }
}

// The app (e.g. AuthProvider) registers what should happen when the session is dead.
let onSessionExpired = () => {};
export function setSessionExpiredHandler(fn) {
  onSessionExpired = typeof fn === 'function' ? fn : () => {};
}

function buildUrl(path, params) {
  const base = BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080');
  const url = new URL(path, base);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (Array.isArray(v)) {
        const seen = new Set();
        v.forEach((item) => {
          if (item !== undefined && item !== null && item !== '') {
            const text = String(item);
            if (!seen.has(text)) {
              seen.add(text);
              url.searchParams.append(k, text);
            }
          }
        });
        return;
      }
      // .set (not .append): the contract rejects duplicate scalar query parameters
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
  }
  return url;
}

export const EXACT_NUMBER_KEYS = Symbol.for('chamtech.exactNumberKeys');
const EXACT_JSON_NUMBER_SENTINEL = Symbol.for('chamtech.exactJsonNumber');
const JSON_NUMBER_TOKEN_RE = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

export class ExactJsonNumber {
  constructor(raw) {
    const clean = String(raw ?? '').trim();
    if (!JSON_NUMBER_TOKEN_RE.test(clean)) {
      throw new Error(`Invalid exact JSON number: ${raw}`);
    }
    this.raw = clean;
    this[EXACT_JSON_NUMBER_SENTINEL] = true;
    Object.freeze(this);
  }

  toString() {
    return this.raw;
  }

  valueOf() {
    return this.raw;
  }
}

export function exactJsonNumber(raw) {
  if (isExactJsonNumber(raw)) return raw;
  return new ExactJsonNumber(raw);
}

export function isExactJsonNumber(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      value[EXACT_JSON_NUMBER_SENTINEL] === true &&
      typeof value.raw === 'string',
  );
}

export function isExactNumericProperty(obj, key) {
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      obj[EXACT_NUMBER_KEYS] instanceof Set &&
      obj[EXACT_NUMBER_KEYS].has(key),
  );
}

function hydrateExactSpecValues(specObj) {
  if (
    !specObj ||
    typeof specObj !== 'object' ||
    typeof specObj.schema_version !== 'number' ||
    !specObj.values ||
    typeof specObj.values !== 'object' ||
    Array.isArray(specObj.values)
  ) {
    return;
  }
  const values = specObj.values;
  for (const key of Object.keys(values)) {
    const entry = values[key];
    if (isExactNumericProperty(values, key)) {
      Object.defineProperty(values, key, {
        value: exactJsonNumber(entry),
        writable: true,
        enumerable: true,
        configurable: true,
      });
    } else if (
      entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      isExactNumericProperty(entry, 'value')
    ) {
      Object.defineProperty(entry, 'value', {
        value: exactJsonNumber(entry.value),
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  }
}

export function stringifyJsonLossless(value, seen = new Set()) {
  if (isExactJsonNumber(value)) return value.raw;
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (type === 'bigint') return value.toString();
  if (type === 'string') return JSON.stringify(value);
  if (type !== 'object') return undefined;

  if (typeof value.toJSON === 'function') {
    return stringifyJsonLossless(value.toJSON(), seen);
  }
  if (seen.has(value)) {
    throw new TypeError('Converting circular structure to JSON');
  }
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const items = value.map((item) => {
        const serialized = stringifyJsonLossless(item, seen);
        return serialized === undefined ? 'null' : serialized;
      });
      return `[${items.join(',')}]`;
    }
    const parts = [];
    for (const key of Object.keys(value)) {
      const serialized = stringifyJsonLossless(value[key], seen);
      if (serialized !== undefined) {
        parts.push(`${JSON.stringify(key)}:${serialized}`);
      }
    }
    return `{${parts.join(',')}}`;
  } finally {
    seen.delete(value);
  }
}

async function send(url, { method, body, rawBody = false, headers, auth, signal, credentials }) {
  const token = tokens.getAccess();
  try {
    return await fetch(url, {
      method,
      signal,
      credentials: credentials || 'omit',
      cache: 'no-store',
      headers: {
        // Only when there is a body: a Content-Type on GET forces a CORS preflight every time.
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(auth && token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body !== undefined ? (rawBody ? String(body) : stringifyJsonLossless(body)) : undefined,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Network error. Please check your connection.', null);
  }
}

const MAX_SAFE_INT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_INT = BigInt(Number.MIN_SAFE_INTEGER);
const PURE_INTEGER_RE = /^-?(?:0|[1-9][0-9]*)$/;

function classifyJsonNumber(tok) {
  if (PURE_INTEGER_RE.test(tok)) {
    if (tok.replace('-', '').length <= 15) {
      return { value: Number(tok), exact: false };
    }
    const big = BigInt(tok);
    if (big >= MIN_SAFE_INT && big <= MAX_SAFE_INT) {
      return { value: Number(tok), exact: false };
    }
    return { value: tok, exact: true };
  }
  const match = /^-?(?:0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/.exec(tok);
  if (!match) {
    return { value: tok, exact: true };
  }
  const exp = match[2] ? Number(match[2]) : 0;
  const unsignedMantissa = tok.replace(/^-/, '').split(/[eE]/)[0].replace('.', '');
  const sigDigits = unsignedMantissa.replace(/^0+/, '').replace(/0+$/, '').length;
  const num = Number(tok);
  if (
    !Number.isFinite(num) ||
    (num === 0 && sigDigits > 0) ||
    sigDigits > 15 ||
    (match[2] && Math.abs(exp) > 15)
  ) {
    return { value: tok, exact: true };
  }
  return { value: num, exact: false };
}

export function parseJsonLossless(text) {
  if (typeof text !== 'string') return null;
  let i = 0;
  const n = text.length;

  function skipWs() {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) i += 1;
      else break;
    }
  }

  function readString() {
    const start = i;
    i += 1; // opening quote
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 0x5c) {
        i += 2;
      } else if (c === 0x22) {
        i += 1;
        return JSON.parse(text.slice(start, i));
      } else {
        i += 1;
      }
    }
    throw new SyntaxError('Unterminated JSON string');
  }

  function readNumber() {
    const start = i;
    if (text[i] === '-') i += 1;
    if (i >= n) throw new SyntaxError('Invalid JSON number');
    if (text[i] === '0') {
      i += 1;
    } else if (text[i] >= '1' && text[i] <= '9') {
      while (i < n && text[i] >= '0' && text[i] <= '9') i += 1;
    } else {
      throw new SyntaxError('Invalid JSON number');
    }
    if (i < n && text[i] === '.') {
      i += 1;
      if (i >= n || text[i] < '0' || text[i] > '9') throw new SyntaxError('Invalid JSON fraction');
      while (i < n && text[i] >= '0' && text[i] <= '9') i += 1;
    }
    if (i < n && (text[i] === 'e' || text[i] === 'E')) {
      i += 1;
      if (i < n && (text[i] === '+' || text[i] === '-')) i += 1;
      if (i >= n || text[i] < '0' || text[i] > '9') throw new SyntaxError('Invalid JSON exponent');
      while (i < n && text[i] >= '0' && text[i] <= '9') i += 1;
    }
    return classifyJsonNumber(text.slice(start, i));
  }

  function readValue() {
    skipWs();
    if (i >= n) throw new SyntaxError('Unexpected end of JSON');
    const ch = text[i];
    if (ch === '"') return { value: readString(), exact: false };
    if (ch === '{') return { value: readObject(), exact: false };
    if (ch === '[') return { value: readArray(), exact: false };
    if (ch === 't' && text.startsWith('true', i)) {
      i += 4;
      return { value: true, exact: false };
    }
    if (ch === 'f' && text.startsWith('false', i)) {
      i += 5;
      return { value: false, exact: false };
    }
    if (ch === 'n' && text.startsWith('null', i)) {
      i += 4;
      return { value: null, exact: false };
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) return readNumber();
    throw new SyntaxError(`Unexpected token in JSON at position ${i}`);
  }

  function readArray() {
    i += 1; // '['
    const arr = [];
    skipWs();
    if (i < n && text[i] === ']') {
      i += 1;
      return arr;
    }
    while (true) {
      const item = readValue();
      arr.push(item.value);
      skipWs();
      if (i >= n) throw new SyntaxError('Unterminated JSON array');
      if (text[i] === ']') {
        i += 1;
        return arr;
      }
      if (text[i] !== ',') throw new SyntaxError('Expected , or ] in JSON array');
      i += 1;
    }
  }

  function readObject() {
    i += 1; // '{'
    const obj = {};
    let exactKeys = null;
    skipWs();
    if (i < n && text[i] === '}') {
      i += 1;
      return obj;
    }
    while (true) {
      skipWs();
      if (i >= n || text[i] !== '"') throw new SyntaxError('Expected JSON string key');
      const key = readString();
      skipWs();
      if (i >= n || text[i] !== ':') throw new SyntaxError('Expected : in JSON object');
      i += 1;
      const val = readValue();
      Object.defineProperty(obj, key, {
        value: val.value,
        writable: true,
        enumerable: true,
        configurable: true,
      });
      if (val.exact) {
        if (!exactKeys) exactKeys = new Set();
        exactKeys.add(key);
      }
      skipWs();
      if (i >= n) throw new SyntaxError('Unterminated JSON object');
      if (text[i] === '}') {
        i += 1;
        if (exactKeys) {
          Object.defineProperty(obj, EXACT_NUMBER_KEYS, {
            value: exactKeys,
            writable: false,
            enumerable: false,
            configurable: false,
          });
        }
        hydrateExactSpecValues(obj);
        return obj;
      }
      if (text[i] !== ',') throw new SyntaxError('Expected , or } in JSON object');
      i += 1;
    }
  }

  const root = readValue();
  skipWs();
  if (i !== n) throw new SyntaxError('Trailing characters in JSON');
  return root.value;
}

const parse = async (res) => {
  if (res.status === 204) return null;
  if (typeof res.text === 'function') {
    try {
      const text = await res.text();
      if (!text) return null;
      return parseJsonLossless(text);
    } catch {
      return null;
    }
  }
  return res.json().catch(() => null);
};

// Auth spec exposes `message` + `detail`; catalog spec only `detail`. Support both.
const toError = (res, data) =>
  new ApiError(res.status, data?.detail ?? data?.message ?? res.statusText, data);

/**
 * options:
 *  - auth (default true): attach the access token and try one refresh on 401.
 *    Pass false for login/register/refresh/logout and public calls where you want no token.
 *  - withHeaders: return { data, headers } (needed because the access JWT arrives in a response header)
 *  - signal: optional AbortSignal
 */
export function assertSession(generation) {
  if (generation !== tokens.getGeneration()) {
    throw new ApiError(409, 'Phiên làm việc đã thay đổi. Vui lòng bắt đầu lại.', { code: 'SESSION_CHANGED' });
  }
}

async function request(path, { method = 'GET', body, rawBody = false, params, headers, auth = true,
  autoRefresh = true, withHeaders = false, signal, credentials, expectedStatus, responseType = 'json' } = {}) {
  const generation = tokens.getGeneration();
  const options = { method, body, rawBody, headers, auth, signal, credentials };
  const url = buildUrl(path, params);
  if (
    auth &&
    tokens.hasSession() &&
    (tokens.isAccessExpiringSoon(30_000) || (!tokens.getAccess() && !autoRefresh))
  ) {
    await refreshSession();
    assertSession(generation);
  }
  let res = await send(url, options);
  if (auth) assertSession(generation);
  if (res.status === 401 && auth && autoRefresh && tokens.hasSession()) {
    await refreshSession();
    assertSession(generation);
    res = await send(url, options);
    if (res.status === 401 && generation === tokens.getGeneration()) {
      tokens.clear();
      onSessionExpired();
    }
  }
  let data;
  if (res.ok && responseType === 'text') {
    data = typeof res.text === 'function' ? await res.text() : '';
  } else if (res.ok && responseType === 'blob') {
    data = typeof res.blob === 'function' ? await res.blob() : null;
  } else {
    data = await parse(res);
  }
  if (auth) assertSession(generation);
  if (!res.ok) throw toError(res, data);
  if (expectedStatus && res.status !== expectedStatus) {
    throw new ApiError(502, 'Phản hồi máy chủ không khớp phiên bản API yêu cầu.', { code: 'CONTRACT_MISMATCH' });
  }
  return withHeaders ? { data, headers: res.headers } : data;
}

export const api = {
  get: (path, params, options) => request(path, { ...options, params }),
  post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
};

// Login/registration-confirmation/refresh return refresh tokens in the JSON body,
// access JWT in the Authorization RESPONSE header.
export function storeSession(headers, body, remember, expectedGeneration) {
  if (expectedGeneration !== undefined && expectedGeneration !== tokens.getGeneration()) {
    // Stale response from a previous generation: ignore to prevent race conditions
    return false;
  }
  const access = headers.get('Authorization')?.replace(/^Bearer /, '');
  if (!access) {
    // Usually means the backend does not send Access-Control-Expose-Headers: Authorization
    throw new ApiError(0, 'Authorization header not readable from the response (CORS expose-headers?)', null);
  }
  if (!body || body.tokenType !== 'Bearer' || !/^[A-Za-z0-9_-]{43}$/.test(body.refreshToken || '') ||
      !Number.isInteger(body.accessTokenExpiresIn) || body.accessTokenExpiresIn <= 0 || body.accessTokenExpiresIn > 900 ||
      !Number.isFinite(Date.parse(body.refreshTokenExpiresAt))) {
    throw new ApiError(502, 'Phản hồi phiên đăng nhập không hợp lệ.', { code: 'CONTRACT_MISMATCH' });
  }
  tokens.setRefresh(body.refreshToken, remember); // first: the old refresh token is already consumed
  tokens.setAccess(access);
  tokens.setAccessExpiresAt(Date.now() + body.accessTokenExpiresIn * 1000);
  tokens.setDeadline(body.refreshTokenExpiresAt);
  return true;
}

let refreshFlight = null;
let uncertainGeneration = null;
const recoveryListeners = new Set();
export function subscribeSessionRecovery(listener) {
  recoveryListeners.add(listener);
  return () => recoveryListeners.delete(listener);
}
export const getRecoveryGeneration = () => uncertainGeneration;

export function refreshSession() {
  const generation = tokens.getGeneration();
  if (uncertainGeneration === generation) {
    return Promise.reject(new ApiError(409, 'Không xác định được kết quả làm mới phiên. Vui lòng đăng nhập lại.', { code: 'SESSION_RECOVERY_REQUIRED' }));
  }
  if (refreshFlight?.generation === generation) return refreshFlight.promise;
  const runRefresh = async () => {
    assertSession(generation);
    const refreshToken = tokens.getRefresh();
    if (!refreshToken) throw new ApiError(401, 'No session', null);
    try {
      const res = await send(buildUrl('/api/auth/refresh'), {
        method: 'POST', body: { refreshToken }, auth: false,
      });
      const data = await parse(res);
      if (res.status === 401 && generation === tokens.getGeneration()) {
        tokens.clear();
        onSessionExpired();
      }
      if (!res.ok) throw toError(res, data);
      assertSession(generation);
      storeSession(res.headers, data, undefined, generation);
    } catch (error) {
      if ((error.status === 0 || error.status >= 500) && generation === tokens.getGeneration()) {
        uncertainGeneration = generation;
        recoveryListeners.forEach((listener) => listener());
        throw new ApiError(409, 'Không xác định được kết quả làm mới phiên. Vui lòng đăng nhập lại.', { code: 'SESSION_RECOVERY_REQUIRED' });
      }
      throw error;
    }
  };
  const promise = (typeof navigator !== 'undefined' && navigator.locks?.request
    ? navigator.locks.request('auth-refresh', runRefresh) : runRefresh());
  const flight = { generation, promise: null };
  flight.promise = promise.finally(() => { if (refreshFlight === flight) refreshFlight = null; });
  refreshFlight = flight;
  return flight.promise;
}
