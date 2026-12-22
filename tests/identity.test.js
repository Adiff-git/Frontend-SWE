import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createMockApiMiddleware, MOCK_RESET_TOKEN, resetMockDb } from '../dev/mockApiPlugin.js';
import { setInitialPassword, register, confirmRegistration, login, getCurrentUser, requestPasswordReset, resetPassword, deactivateAccount } from '../src/api/auth.js';
import { api, refreshSession, setSessionExpiredHandler, subscribeSessionRecovery, getRecoveryGeneration } from '../src/api/client.js';
import { tokens } from '../src/api/tokenStore.js';
import { requestInitialPasswordLink, createEmailChallenge, confirmEmailChallenge, reauthenticate, exchangeGoogleCode, startGoogleAttempt } from '../src/api/identity.js';
import { uploadImageBytes } from '../src/api/media.js';
import { createPkce } from '../src/features/customer/auth/googleFlow.js';

const storage = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
};
function resetSession() {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
  tokens.clear();
  setSessionExpiredHandler(null);
}

test('initial password authenticates only the bodyless setup request', async (t) => {
  resetSession();
  tokens.setAccess('test-access');
  t.after(() => tokens.clear());
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ path: new URL(url).pathname, ...options });
    return new Response(null, { status: calls.length === 1 ? 202 : 204 });
  });
  await requestInitialPasswordLink();
  const token = 'a'.repeat(300);
  await setInitialPassword(token, 'some password');
  const [request, submit] = calls;
  assert.equal(request.path, '/api/me/password/setup-link');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.Authorization, 'Bearer test-access');
  assert.equal(request.body, undefined);
  assert.equal(submit.path, '/api/auth/initial-password');
  assert.equal(submit.method, 'POST');
  assert.equal(submit.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(submit.body), { token, newPassword: 'some password' });
});

test('shared API completes signup, keeps official email until proof confirmation and preserves a session after bad reauth', async () => {
  resetSession(); resetMockDb();
  const middleware = createMockApiMiddleware();
  const server = http.createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const original = globalThis.fetch;
  globalThis.fetch = (url, options) => original(new URL(new URL(url).pathname, base), options);
  try {
    const pending = await register('flow@example.com', 'initial password');
    assert.equal(tokens.hasSession(), false);
    const session = await confirmRegistration(pending, '000123', 'chosen password');
    assert.equal(session.committed, true);
    assert.equal(tokens.hasSession(), true);
    assert.ok(tokens.getSessionMarker());
    const profile = await getCurrentUser();
    assert.equal(profile.emailVerified, true);
    const challenge = await createEmailChallenge('EMAIL_CHANGE', 'next@example.com');
    assert.equal((await api.get('/api/me')).email, 'flow@example.com');
    const access = tokens.getAccess();
    await assert.rejects(reauthenticate('EMAIL_CHANGE', 'wrong'), { status: 401 });
    assert.equal(tokens.getAccess(), access);
    const proof = await reauthenticate('EMAIL_CHANGE', 'chosen password');
    await confirmEmailChallenge(challenge.id, '000123', proof.recentAuthProof);
    assert.equal((await api.get('/api/me')).email, 'next@example.com');
    await assert.rejects(api.put('/api/me', { email: null }), { status: 400, code: 'EMAIL_VERIFICATION_REQUIRED' });
    const refresh = tokens.getRefresh();
    await api.put('/api/auth/password', { currentPassword: 'chosen password', newPassword: 'replacement password' }, { autoRefresh: false });
    const response = await original(`${base}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }) });
    assert.equal(response.status, 401);
  } finally {
    globalThis.fetch = original;
    tokens.clear();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('old authenticated requests cannot refresh or retry under a replacement account', async () => {
  resetSession();
  tokens.setAccess('old-access'); tokens.setRefresh('old-refresh', false);
  const original = globalThis.fetch;
  let release;
  let count = 0;
  globalThis.fetch = () => { count += 1; return new Promise((resolve) => { release = resolve; }); };
  try {
    const pending = api.put('/api/me', { displayName: 'Old account' });
    tokens.clear(); tokens.setAccess('new-access'); tokens.setRefresh('new-refresh', false);
    release(new Response('{}', { status: 401 }));
    await assert.rejects(pending, { code: 'SESSION_CHANGED' });
    assert.equal(count, 1);
    assert.equal(tokens.getAccess(), 'new-access');
  } finally { globalThis.fetch = original; tokens.clear(); }
});

test('ambiguous refresh is suspended until a new session instead of replaying a consumed secret', async () => {
  resetSession(); tokens.setRefresh('refresh', false);
  const original = globalThis.fetch;
  let count = 0;
  globalThis.fetch = async () => { count += 1; throw new TypeError('Disconnected'); };
  try {
    await assert.rejects(refreshSession(), { code: 'SESSION_RECOVERY_REQUIRED' });
    await assert.rejects(refreshSession(), { code: 'SESSION_RECOVERY_REQUIRED' });
    assert.equal(count, 1);
  } finally { globalThis.fetch = original; tokens.clear(); }
});

test('a replacement session does not inherit the previous refresh flight', async () => {
  resetSession(); tokens.setRefresh('old-secret', false);
  const original = globalThis.fetch;
  let release;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) return new Promise((resolve) => { release = resolve; });
    return new Response(JSON.stringify({ tokenType: 'Bearer', accessTokenExpiresIn: 900,
      refreshToken: 'A'.repeat(43), refreshTokenExpiresAt: new Date(Date.now() + 60000).toISOString() }),
    { status: 200, headers: { Authorization: 'Bearer new-access' } });
  };
  try {
    const first = refreshSession();
    tokens.clear(); tokens.setRefresh('new-secret', false);
    const replacement = refreshSession();
    assert.notEqual(replacement, first);
    const oldFailure = assert.rejects(first, { status: 401 });
    release(new Response('{}', { status: 401 }));
    await oldFailure;
    await replacement;
    assert.equal(calls, 2);
    assert.equal(tokens.getAccess(), 'new-access');
    assert.equal(tokens.getRefresh(), 'A'.repeat(43));
  } finally { globalThis.fetch = original; tokens.clear(); }
});

test('a stale successful login cannot commit session tokens', async () => {
  resetSession();
  const original = globalThis.fetch;
  let release;
  globalThis.fetch = () => new Promise((resolve) => { release = resolve; });
  try {
    const pending = login('old', 'password');
    tokens.clear(); tokens.setRefresh('current', false); tokens.setAccess('current-access');
    release(new Response(JSON.stringify({ refreshToken: 'stale' }), { status: 200, headers: { Authorization: 'Bearer stale-access' } }));
    await assert.rejects(pending, { code: 'SESSION_CHANGED' });
    assert.equal(tokens.getAccess(), 'current-access');
  } finally { globalThis.fetch = original; tokens.clear(); }
});

test('Google LINK/REAUTH exchanges attach bearer without creating a session; initiation includes credentials', async () => {
  resetSession(); tokens.setAccess('active'); tokens.setRefresh('unchanged', false);
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), ...options });
    return new Response(JSON.stringify({ connected: true, linkedAt: null }), { status: 200 });
  };
  try {
    await startGoogleAttempt('LOGIN', { codeChallenge: 'test', codeChallengeMethod: 'S256' });
    assert.equal(requests[0].credentials, 'include');
    assert.equal(requests[0].headers.Authorization, undefined);
    await exchangeGoogleCode('code', 'verifier', 'LINK');
    await exchangeGoogleCode('code', 'verifier', 'REAUTH');
    assert.equal(requests[1].headers.Authorization, 'Bearer active');
    assert.equal(tokens.getRefresh(), 'unchanged');
  } finally { globalThis.fetch = original; tokens.clear(); }
});

test('signed image transport sends untouched URL and raw bytes without application credentials', async () => {
  resetSession(); tokens.setAccess('private-access');
  const original = globalThis.fetch;
  const file = new Blob(['image'], { type: 'image/png' });
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://storage.example.test/asset?signature=synthetic');
    assert.equal(options.body, file);
    assert.deepEqual(options.headers, { 'Content-Type': 'image/png' });
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return new Response(null, { status: 200 });
  };
  try { await uploadImageBytes('https://storage.example.test/asset?signature=synthetic', file); }
  finally { globalThis.fetch = original; tokens.clear(); }
});

test('PKCE creates an S256 challenge from its random verifier', async () => {
  const { verifier, challenge } = await createPkce();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const expected = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(challenge, expected);
});

test('password reset and account deactivation follow V50 API contracts and session revocation rules', async () => {
  resetSession(); resetMockDb();
  const middleware = createMockApiMiddleware();
  const server = http.createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const original = globalThis.fetch;
  globalThis.fetch = (url, options) => original(new URL(new URL(url).pathname, base), options);
  try {
    // 1. Login and confirm active session
    await login('tuananh@chamtech.vn', 'password123');
    const oldRefresh = tokens.getRefresh();

    // 2. Request password reset (always 202, even for unknown email)
    await requestPasswordReset('unknown@example.com');
    await requestPasswordReset('tuananh@chamtech.vn');

    // 3. Weak password fails with 400 and does NOT consume reset token
    await assert.rejects(resetPassword(MOCK_RESET_TOKEN, 'short'), { status: 400 });

    // 4. Valid password reset returns 204, revokes existing sessions, and consumes token
    await resetPassword(MOCK_RESET_TOKEN, 'newPassword123');
    await assert.rejects(resetPassword(MOCK_RESET_TOKEN, 'anotherPassword123'), { status: 422, code: 'RESET_TOKEN_INVALID' });
    const oldRefreshRes = await original(`${base}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: oldRefresh }),
    });
    assert.equal(oldRefreshRes.status, 401);

    // 5. Login with new password works; deactivate rejects wrong password and succeeds with right password
    await login('tuananh@chamtech.vn', 'newPassword123');
    const preDeactivateRefresh = tokens.getRefresh();
    await assert.rejects(deactivateAccount('wrongPassword'), { status: 400 });
    await deactivateAccount('newPassword123');
    const afterDeactivateRes = await original(`${base}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: preDeactivateRefresh }),
    });
    assert.equal(afterDeactivateRes.status, 401);

    // 6. Signing back in with right password reactivates the account
    const reactivated = await login('tuananh@chamtech.vn', 'newPassword123');
    assert.equal(reactivated.committed, true);
  } finally {
    globalThis.fetch = original;
    tokens.clear();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('tab-only rotation and repeated clear preserve the remembered account without adopting it', () => {
  resetSession();
  tokens.setRefresh('private', false);
  tokens.setSessionMarker('private-marker', false);
  localStorage.setItem('refreshToken', 'other');
  localStorage.setItem('authSessionMarker', 'other-marker');
  tokens.setRefresh('rotated');
  assert.equal(tokens.getRefresh(), 'rotated');
  assert.equal(tokens.isRemembered(), false);
  tokens.clear();
  tokens.clear();
  assert.equal(tokens.hasSession(), false);
  assert.equal(tokens.getSessionMarker(), null);
  assert.equal(localStorage.getItem('refreshToken'), 'other');
  assert.equal(localStorage.getItem('authSessionMarker'), 'other-marker');
  tokens.setRefresh('new', true);
  assert.equal(tokens.getRefresh(), 'new');
});

test('a failed proactive refresh publishes recovery for the active session', async () => {
  resetSession();
  tokens.setRefresh('refresh', false);
  tokens.setAccess('expiring');
  tokens.setAccessExpiresAt(Date.now() + 1000);
  const original = globalThis.fetch;
  const events = [];
  const unsubscribe = subscribeSessionRecovery(() => events.push(getRecoveryGeneration()));
  globalThis.fetch = async () => new Response(null, { status: 503 });
  try {
    await assert.rejects(deactivateAccount('test'), { code: 'SESSION_RECOVERY_REQUIRED' });
    assert.deepEqual(events, [tokens.getGeneration()]);
  } finally {
    globalThis.fetch = original;
    unsubscribe();
    tokens.clear();
  }
});
