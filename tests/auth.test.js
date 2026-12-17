import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validateAuth,
  validatePasswordResetRequest,
  validatePasswordReset,
  validateCurrentPassword,
  authErrorMessage,
  passwordResetErrorMessage,
  accountSecurityErrorMessage,
  googleAuthErrorMessage,
} from '../src/features/customer/auth/authValidation.js'
import { tokens } from '../src/api/tokenStore.js'
import { api, refreshSession, setSessionExpiredHandler } from '../src/api/client.js'

const form = { email: 'user@example.com', password: 'password123', confirmPassword: 'password123', displayName: '' }

test('registration validates confirmation, email and Unicode password limits', () => {
  assert.deepEqual(validateAuth(form, true), {})
  assert.match(validateAuth({ ...form, email: 'invalid-email' }, true).email, /hợp lệ/)
  assert.match(validateAuth({ ...form, email: '' }, true).email, /nhập email/)
  assert.match(validateAuth({ ...form, confirmPassword: 'different' }, true).confirmPassword, /khớp/)
  const tooManyBytes = '😀'.repeat(19)
  assert.match(validateAuth({ ...form, password: tooManyBytes, confirmPassword: tooManyBytes }, true).password, /72/)
  const eightCodePoints = '😀'.repeat(8)
  assert.deepEqual(validateAuth({ ...form, password: eightCodePoints, confirmPassword: eightCodePoints }, true), {})
  assert.match(validateAuth({ ...form, displayName: 'x'.repeat(101) }, true).displayName, /100/)
})

test('login allows existing short passwords and email without changing password whitespace', () => {
  assert.deepEqual(validateAuth({ ...form, email: 'user@example.com', password: ' x ' }, false), {})
  assert.match(validateAuth({ ...form, email: '  ' }, false).email, /nhập/)
  assert.deepEqual(validateAuth({ ...form, email: 'legacy_username' }, false), {})
})

test('authErrorMessage returns localized friendly error messages', () => {
  assert.match(authErrorMessage({ status: 401 }, false), /Email hoặc mật khẩu không đúng/)
  assert.match(authErrorMessage({ status: 409 }, true), /Email đã được sử dụng/)
  assert.match(authErrorMessage({ status: 429 }, false), /quá nhiều lần/)
})

test('Google initiation failures do not blame password credentials and preserve actionable errors', () => {
  for (const status of [400, 401, 403, 404, 503]) {
    assert.match(googleAuthErrorMessage({ status }), /Chưa thể đăng nhập bằng Google/)
    assert.doesNotMatch(googleAuthErrorMessage({ status }), /mật khẩu không đúng/)
  }
  assert.match(googleAuthErrorMessage({ status: 409, code: 'ACCOUNT_CONNECTION_REQUIRED' }), /liên kết Google/)
  assert.match(googleAuthErrorMessage({ status: 409, code: 'SESSION_CHANGED' }), /Phiên đăng nhập/)
  assert.match(googleAuthErrorMessage({ status: 0 }), /Không thể kết nối/)
  assert.match(googleAuthErrorMessage({ status: 0 }), /Chưa thể đăng nhập bằng Google/)
  assert.match(authErrorMessage({ status: 401 }, false), /Email hoặc mật khẩu không đúng/)
})

test('remember preference survives refresh rotation and logout clears both stores', () => {
  const storage = () => {
    const entries = new Map()
    return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) }
  }
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()
  tokens.setRefresh('tab-token', false)
  tokens.setRefresh('tab-rotation')
  assert.equal(sessionStorage.getItem('refreshToken'), 'tab-rotation')
  assert.equal(localStorage.getItem('refreshToken'), null)
  tokens.setRefresh('persistent-token', true)
  tokens.setRefresh('persistent-rotation')
  assert.equal(localStorage.getItem('refreshToken'), 'persistent-rotation')
  assert.equal(sessionStorage.getItem('refreshToken'), null)
  tokens.setAccess('access-token')
  assert.equal(tokens.hasSession(), true)
  tokens.clear()
  assert.equal(tokens.hasSession(), false)
  assert.equal(tokens.getAccess(), null)
  assert.equal(tokens.getRefresh(), null)
})

test('stale refresh rejection (401) does not clear newer session or trigger onSessionExpired', async () => {
  const originalFetch = globalThis.fetch
  const storage = () => {
    const entries = new Map()
    return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) }
  }
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()

  let expiredCalled = false
  setSessionExpiredHandler(() => { expiredCalled = true })

  // 1. Set up session 1
  tokens.clear()
  tokens.setRefresh('old-refresh-token', false)
  tokens.setAccess('old-access-token')

  // 2. Start refresh with deferred response
  let resolveRefresh
  globalThis.fetch = () =>
    new Promise((resolve) => {
      resolveRefresh = resolve
    })

  const refreshPromise = refreshSession()

  // 3. User logs in with a new session while refresh is pending
  tokens.clear()
  tokens.setRefresh('new-refresh-token', false)
  tokens.setAccess('new-access-token')

  // 4. Old refresh arrives with 401
  resolveRefresh({
    status: 401,
    ok: false,
    statusText: 'Unauthorized',
    json: async () => ({ message: 'Old token expired' }),
  })

  await assert.rejects(refreshPromise)

  // 5. Verify newer session is intact and expired handler was not triggered
  assert.equal(tokens.getAccess(), 'new-access-token')
  assert.equal(tokens.getRefresh(), 'new-refresh-token')
  assert.equal(tokens.hasSession(), true)
  assert.equal(expiredCalled, false)

  globalThis.fetch = originalFetch
})

test('legitimate refresh rejection (401) clears matching session and triggers onSessionExpired', async () => {
  const originalFetch = globalThis.fetch
  const storage = () => {
    const entries = new Map()
    return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) }
  }
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()

  let expiredCalled = false
  setSessionExpiredHandler(() => { expiredCalled = true })

  tokens.clear()
  tokens.setRefresh('active-refresh-token', false)
  tokens.setAccess('active-access-token')

  globalThis.fetch = async () => ({
    status: 401,
    ok: false,
    statusText: 'Unauthorized',
    json: async () => ({ message: 'Session expired' }),
  })

  await assert.rejects(refreshSession())

  assert.equal(tokens.hasSession(), false)
  assert.equal(tokens.getAccess(), null)
  assert.equal(tokens.getRefresh(), null)
  assert.equal(expiredCalled, true)

  globalThis.fetch = originalFetch
})

test('password reset and account security validators enforce policy and localize errors', () => {
  assert.equal(validatePasswordResetRequest('user@example.com'), null)
  assert.match(validatePasswordResetRequest(''), /nhập email/)
  assert.match(validatePasswordResetRequest('not-an-email'), /không hợp lệ/)

  assert.deepEqual(validatePasswordReset({ newPassword: 'password123', confirmPassword: 'password123' }), {})
  assert.match(validatePasswordReset({ newPassword: 'short', confirmPassword: 'short' }).newPassword, /8 ký tự/)
  assert.match(validatePasswordReset({ newPassword: 'password123', confirmPassword: 'other' }).confirmPassword, /khớp/)
  const tooLong = '😀'.repeat(19)
  assert.match(validatePasswordReset({ newPassword: tooLong, confirmPassword: tooLong }).newPassword, /72/)

  assert.equal(validateCurrentPassword('secret123'), null)
  assert.match(validateCurrentPassword(''), /mật khẩu hiện tại/)
  assert.match(validateCurrentPassword(tooLong), /72/)

  assert.match(passwordResetErrorMessage({ status: 422, code: 'RESET_TOKEN_INVALID' }), /hết hạn/)
  assert.match(passwordResetErrorMessage({ status: 429, code: 'RATE_LIMITED' }), /quá nhiều lần/)
  assert.match(accountSecurityErrorMessage({ status: 403, code: 'ADMIN_CANNOT_DEACTIVATE' }), /quản trị viên/)
  assert.match(accountSecurityErrorMessage({ status: 409, code: 'PASSWORD_REQUIRED' }), /tạo mật khẩu/)
  assert.match(accountSecurityErrorMessage({ status: 400, message: 'Current password is incorrect' }), /hiện tại không đúng/)
  assert.match(accountSecurityErrorMessage({ status: 400, message: 'New password must be different' }), /phải khác/)
  assert.match(accountSecurityErrorMessage({ status: 409, code: 'EMAIL_UNAVAILABLE' }), /không khả dụng/)
  assert.match(accountSecurityErrorMessage({ status: 400, code: 'VERIFICATION_FAILED' }), /Mã xác nhận/)
  assert.match(accountSecurityErrorMessage({ status: 409, code: 'GOOGLE_CONNECTION_CONFLICT' }), /liên kết/)

  // Whitespace-only passwords rejected on signup & reset, allowed on login
  assert.match(validateAuth({ ...form, password: '        ', confirmPassword: '        ' }, true).password, /khoảng trắng/)
  assert.match(validatePasswordReset({ newPassword: '        ', confirmPassword: '        ' }).newPassword, /khoảng trắng/)
  assert.deepEqual(validateAuth({ ...form, password: '        ' }, false), {})
})

test('proactive pre-refresh rotates expiring access token before autoRefresh:false identity request', async () => {
  const originalFetch = globalThis.fetch
  const storage = () => {
    const entries = new Map()
    return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key) }
  }
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()

  tokens.clear()
  tokens.setRefresh('B'.repeat(43), false)
  tokens.setAccess('stale-jwt')
  tokens.setAccessExpiresAt(Date.now() - 1000) // already expired

  const seen = []
  globalThis.fetch = async (url, options) => {
    seen.push({ pathname: new URL(String(url)).pathname, auth: options.headers?.Authorization })
    if (String(url).includes('/api/auth/refresh')) {
      return new Response(
        JSON.stringify({
          tokenType: 'Bearer',
          accessTokenExpiresIn: 900,
          refreshToken: 'C'.repeat(43),
          refreshTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
        { status: 200, headers: { Authorization: 'Bearer fresh-jwt' } },
      )
    }
    return new Response(JSON.stringify({ recentAuthProof: 'proof-1', expiresAt: new Date(Date.now() + 60_000).toISOString() }), { status: 200 })
  }

  try {
    const result = await api.post('/api/me/reauthentications', { operation: 'EMAIL_CHANGE', password: 'secret' }, { autoRefresh: false })
    assert.equal(result.recentAuthProof, 'proof-1')
    assert.deepEqual(seen, [
      { pathname: '/api/auth/refresh', auth: undefined },
      { pathname: '/api/me/reauthentications', auth: 'Bearer fresh-jwt' },
    ])
  } finally {
    globalThis.fetch = originalFetch
    tokens.clear()
  }
})
