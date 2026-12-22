import { describe, expect, it, vi, beforeEach } from 'vitest';
import { StrictMode } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { makeAuthValue } from '../mocks/authFixtures.js';
import ForgotPasswordScreen from '../../src/features/customer/auth/ForgotPasswordScreen.jsx';
import ResetPasswordScreen from '../../src/features/customer/auth/ResetPasswordScreen.jsx';
import AccountSecurity from '../../src/features/customer/account/AccountSecurity.jsx';
import LogoutConfirmDialog from '../../src/features/customer/account/LogoutConfirmDialog.jsx';
import ProtectedRoute from '../../src/components/ProtectedRoute.jsx';
import { tokens } from '../../src/api/tokenStore';
import GoogleCallbackPage from '../../src/pages/Auth/GoogleCallbackPage';
import { requestInitialPasswordLink, createEmailChallenge, exchangeGoogleCode, getEmailChallenge } from '../../src/api/identity';
import * as googleFlow from '../../src/features/customer/auth/googleFlow';
import GuestRoute from '../../src/components/GuestRoute.jsx';
import AddressCard from '../../src/features/customer/account/AddressCard.jsx';
import AddressDeleteDialog from '../../src/features/customer/account/AddressDeleteDialog.jsx';

vi.mock('../../src/api/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    setInitialPassword: vi.fn(),
    deactivateAccount: vi.fn(),
    changePassword: vi.fn(),
  };
});

vi.mock('../../src/api/identity', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requestInitialPasswordLink: vi.fn(),
    createEmailChallenge: vi.fn(),
    getEmailChallenge: vi.fn(),
    exchangeGoogleCode: vi.fn(),
    getGoogleConnection: vi.fn().mockResolvedValue({ connected: false, linkedAt: null }),
  };
});

import { setInitialPassword, requestPasswordReset, resetPassword, deactivateAccount } from '../../src/api/auth';

describe('Auth password reset and account deactivation screens', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ForgotPasswordScreen validates email and shows non-enumerating confirmation after 202', async () => {
    const user = userEvent.setup();
    requestPasswordReset.mockResolvedValueOnce(null);

    renderWithProviders(<ForgotPasswordScreen />, { initialEntries: ['/forgot-password'] });

    await user.click(screen.getByRole('button', { name: /Gửi liên kết đặt lại mật khẩu/i }));
    expect(screen.getByText(/Vui lòng nhập email/i)).toBeInTheDocument();
    expect(requestPasswordReset).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Email/i), 'khach@example.com');
    await user.click(screen.getByRole('button', { name: /Gửi liên kết đặt lại mật khẩu/i }));

    expect(await screen.findByRole('heading', { name: /Kiểm tra hộp thư của bạn/i })).toBeInTheDocument();
    expect(requestPasswordReset).toHaveBeenCalledWith('khach@example.com');
    expect(screen.getByText(/khach@example\.com/i)).toBeInTheDocument();
  });


  it('requests a link for the verified profile and handles stale verification', async () => {
    const user = userEvent.setup();
    const refreshProfile = vi.fn().mockResolvedValue(null);
    requestInitialPasswordLink.mockRejectedValueOnce({ status: 409, code: 'VERIFIED_EMAIL_REQUIRED' }).mockResolvedValueOnce(null);
    renderWithProviders(<AccountSecurity />, {
      authValue: makeAuthValue({ refreshProfile, user: { id: 1, email: 'me@example.com', emailVerified: true, hasLocalPassword: false } }),
    });
    await user.click(screen.getByRole('button', { name: 'Tạo mật khẩu' }));
    expect(screen.queryByLabelText(/^Mật khẩu mới/i)).not.toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Gửi liên kết tạo mật khẩu' });
    await user.click(send);
    expect(await screen.findByText(/Vui lòng xác thực email trước/)).toBeInTheDocument();
    expect(refreshProfile).toHaveBeenCalled();
    await user.click(send);
    expect(await screen.findByText(/kiểm tra hộp thư me@example.com.*5 phút/i)).toBeInTheDocument();
    expect(requestInitialPasswordLink).toHaveBeenCalledWith();
  });

  it('requires verified email for the first password', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountSecurity />, {
      authValue: makeAuthValue({ user: { id: 1, email: 'me@example.com', emailVerified: false, hasLocalPassword: false } }),
    });
    await user.click(screen.getByRole('button', { name: 'Tạo mật khẩu' }));
    expect(screen.getByRole('button', { name: 'Gửi liên kết tạo mật khẩu' })).toBeDisabled();
  });

  it('discards a previous setup token when a malformed link replaces it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><Link to="/set-initial-password#token=short">Another link</Link><ResetPasswordScreen initialPassword /></>, {
      initialEntries: ['/set-initial-password#token=' + 'a'.repeat(300)],
    });
    await user.type(screen.getByLabelText(/^Mật khẩu mới/i), 'newSecret123');
    await user.click(screen.getByText('Another link'));
    expect(await screen.findByText('Liên kết không còn hiệu lực')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Mật khẩu mới/i)).not.toBeInTheDocument();
    expect(setInitialPassword).not.toHaveBeenCalled();
  });

  it.each(['success', 'expired'])('scrubs the setup fragment and waits for submission (%s)', async (result) => {
    const user = userEvent.setup();
    const logout = vi.fn().mockResolvedValue(undefined);
    const token = 'a'.repeat(310);
    if (result === 'success') setInitialPassword.mockResolvedValueOnce(null);
    else setInitialPassword.mockRejectedValueOnce({ status: 422, code: 'INITIAL_PASSWORD_LINK_INVALID' });
    function LocationSpy() {
      return <output data-testid="fragment">{useLocation().hash}</output>;
    }
    renderWithProviders(
      <Routes>
        <Route path="/set-initial-password" element={<><LocationSpy /><ResetPasswordScreen initialPassword /></>} />
        <Route path="/login" element={<p>Login target</p>} />
      </Routes>,
      { initialEntries: ['/set-initial-password#token=' + token], authValue: makeAuthValue({ logout }) },
    );
    await waitFor(() => expect(screen.getByTestId('fragment')).toBeEmptyDOMElement());
    expect(setInitialPassword).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/^Mật khẩu mới/i), 'newSecret123');
    await user.type(screen.getByLabelText(/^Xác nhận mật khẩu mới/i), 'newSecret123');
    await user.click(screen.getByRole('button', { name: 'Tạo mật khẩu' }));
    expect(setInitialPassword).toHaveBeenCalledWith(token, 'newSecret123');
    expect(resetPassword).not.toHaveBeenCalled();
    if (result === 'success') {
      expect(await screen.findByText('Login target')).toBeInTheDocument();
      expect(logout).toHaveBeenCalled();
    } else {
      expect(await screen.findByRole('link', { name: 'Yêu cầu liên kết mới' })).toHaveAttribute('href', '/profile/info');
      expect(logout).not.toHaveBeenCalled();
    }
  });

  it('ResetPasswordScreen shows recovery state when token is missing', () => {
    renderWithProviders(<ResetPasswordScreen />, { initialEntries: ['/reset-password'] });
    expect(screen.getByRole('heading', { name: /Liên kết không còn hiệu lực/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Yêu cầu liên kết mới/i })).toHaveAttribute('href', '/forgot-password');
  });

  it('ResetPasswordScreen scrubs token from Router location, submits new password, logs out, and navigates to /login', async () => {
    const user = userEvent.setup();
    const logout = vi.fn().mockResolvedValue(undefined);
    resetPassword.mockResolvedValueOnce(null);

    function LocationSpy() {
      const loc = useLocation();
      return <output data-testid="loc-search">{loc.search}</output>;
    }

    renderWithProviders(
      <Routes>
        <Route path="/reset-password" element={<><LocationSpy /><ResetPasswordScreen /></>} />
        <Route path="/login" element={<div>Login Page Target</div>} />
      </Routes>,
      {
        initialEntries: ['/reset-password?token=valid-reset-token-123&keep=1'],
        authValue: makeAuthValue({ logout }),
      },
    );

    await waitFor(() => {
      expect(screen.getByTestId('loc-search')).toHaveTextContent('?keep=1');
    });

    await user.type(screen.getByLabelText(/^Mật khẩu mới/i), 'newSecret123');
    await user.type(screen.getByLabelText(/^Xác nhận mật khẩu mới/i), 'newSecret123');
    await user.click(screen.getByRole('button', { name: /Cập nhật mật khẩu/i }));

    await waitFor(() => {
      expect(resetPassword).toHaveBeenCalledWith('valid-reset-token-123', 'newSecret123');
      expect(logout).toHaveBeenCalled();
      expect(screen.getByText('Login Page Target')).toBeInTheDocument();
    });
  });

  it('AccountSecurity uses outline secondary buttons and confirms account deactivation in a dialog', async () => {
    const user = userEvent.setup();
    const clearSession = vi.fn();
    deactivateAccount.mockResolvedValueOnce(null);

    renderWithProviders(
      <Routes>
        <Route path="/profile/info" element={<AccountSecurity />} />
        <Route path="/login" element={<div>Deactivated Login Target</div>} />
      </Routes>,
      {
        initialEntries: ['/profile/info'],
        authValue: makeAuthValue({
          clearSession,
          refreshProfile: vi.fn().mockResolvedValue(null),
          user: {
            id: 1,
            username: 'chamtech_user',
            email: 'user@example.com',
            emailVerified: true,
            hasLocalPassword: true,
          },
        }),
      },
    );

    const changeEmailBtn = screen.getByRole('button', { name: /Đổi email/i });
    expect(changeEmailBtn).toHaveClass('button--outline');
    expect(changeEmailBtn).not.toHaveAttribute('variant');
    expect(screen.queryByLabelText(/^Mật khẩu mới/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));
    expect(screen.getByLabelText(/^Mật khẩu mới/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Vô hiệu hóa tài khoản/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();

    const dialogPwd = screen.getByPlaceholderText(/Nhập mật khẩu hiện tại/i);
    await user.type(dialogPwd, 'password123');
    await user.click(screen.getByRole('button', { name: /Xác nhận vô hiệu hóa/i }));

    await waitFor(() => {
      expect(deactivateAccount).toHaveBeenCalledWith('password123');
      expect(clearSession).toHaveBeenCalled();
      expect(screen.getByText('Deactivated Login Target')).toBeInTheDocument();
    });
  });

  it('AccountSecurity disables account deactivation when user has no local password', () => {
    renderWithProviders(<AccountSecurity />, {
      initialEntries: ['/profile/info'],
      authValue: makeAuthValue({
        refreshProfile: vi.fn().mockResolvedValue(null),
        user: {
          id: 2,
          username: 'google_user',
          email: 'google@example.com',
          emailVerified: true,
          hasLocalPassword: false,
        },
      }),
    });

    const deactivateBtn = screen.getByRole('button', { name: /Vô hiệu hóa tài khoản/i });
    expect(deactivateBtn).toBeDisabled();
    expect(screen.getByText(/cần tạo mật khẩu ở mục phía trên trước khi vô hiệu hóa/i)).toBeInTheDocument();
  });

  it('ProtectedRoute and GuestRoute hide Retry and require re-login on SESSION_RECOVERY_REQUIRED', () => {
    const recoveryAuth = makeAuthValue({
      status: 'error',
      isAuthenticated: false,
      user: null,
      error: {
        status: 409,
        code: 'SESSION_RECOVERY_REQUIRED',
        type: 'server',
        message: 'Không xác định được kết quả làm mới phiên. Vui lòng đăng nhập lại.',
      },
    });

    const { unmount } = renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/profile/info" element={<div>Private</div>} />
        </Route>
      </Routes>,
      { initialEntries: ['/profile/info'], authValue: recoveryAuth },
    );

    expect(screen.queryByRole('button', { name: /Thử lại/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đăng nhập lại/i })).toBeInTheDocument();
    unmount();

    renderWithProviders(
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<div>Login</div>} />
        </Route>
      </Routes>,
      { initialEntries: ['/login'], authValue: recoveryAuth },
    );

    expect(screen.queryByRole('button', { name: /Thử lại/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đăng nhập lại/i })).toBeInTheDocument();
  });

  it('LogoutConfirmDialog uses outline emphasis without variant attribute', () => {
    renderWithProviders(
      <LogoutConfirmDialog open onClose={() => {}} onConfirm={() => {}} pending={false} />,
      { initialEntries: ['/'] },
    );
    const stayBtn = screen.getByRole('button', { name: /Ở lại/i });
    expect(stayBtn).toHaveClass('button--outline');
    expect(stayBtn).not.toHaveAttribute('variant');
  });
});

it('keeps a replacement session and acknowledges a delayed reset', async () => {
  const user = userEvent.setup();
  const logout = vi.fn();
  const pending = Promise.withResolvers();
  resetPassword.mockReturnValueOnce(pending.promise);
  renderWithProviders(<ResetPasswordScreen />, {
    initialEntries: ['/reset-password?token=first'], authValue: makeAuthValue({ logout }),
  });
  await user.type(screen.getByLabelText(/^Mật khẩu mới/i), 'newSecret123');
  await user.type(screen.getByLabelText(/^Xác nhận mật khẩu mới/i), 'newSecret123');
  await user.click(screen.getByRole('button', { name: /Cập nhật mật khẩu/i }));
  tokens.nextGeneration();
  await act(async () => pending.resolve());
  expect(await screen.findByText('Đã đặt lại mật khẩu')).toBeInTheDocument();
  expect(logout).not.toHaveBeenCalled();
});

it('offers Google reauthentication when the proof expires in an open panel', async () => {
  vi.useFakeTimers();
  const proof = vi.spyOn(googleFlow, 'takeGoogleProof').mockReturnValue({
    operation: 'CONNECT_GOOGLE',
    recentAuthProof: 'test-proof',
    sessionMarker: tokens.getSessionMarker(),
    expiresAt: new Date(Date.now() + 300000).toISOString(),
  });
  try {
    renderWithProviders(<AccountSecurity />);
    await act(async () => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByRole('button', { name: 'Hoàn tất liên kết Google' })).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(300000));
    expect(screen.getByRole('button', { name: 'Xác thực Google để liên kết' })).toBeInTheDocument();
  } finally {
    proof.mockRestore();
    vi.useRealTimers();
  }
});

it('shows the actual OTP recipient when switching from an email change to verification', async () => {
  const user = userEvent.setup();
  const current = 'current@example.com';
  const next = 'next@example.com';
  const challenge = { deliveryStatus: 'SENT', expiresAt: new Date(Date.now() + 600000).toISOString() };
  createEmailChallenge
    .mockResolvedValueOnce({ ...challenge, id: 'change' })
    .mockResolvedValueOnce({ ...challenge, id: 'verify' })
    .mockResolvedValueOnce({ ...challenge, id: 'resend' });
  renderWithProviders(<AccountSecurity />, {
    authValue: makeAuthValue({ user: { id: 1, email: current, emailVerified: false, hasLocalPassword: true } }),
  });
  await user.click(screen.getByRole('button', { name: 'Đổi email' }));
  const email = screen.getByLabelText(/^Email mới/);
  await user.clear(email);
  await user.type(email, next);
  await user.click(screen.getByRole('button', { name: 'Gửi mã tới email mới' }));
  expect(await screen.findByText(/Đổi email · Nhận mã tại/)).toHaveTextContent(next);
  await user.type(screen.getByLabelText(/^Mã xác nhận email/), '123456');
  await user.click(screen.getByRole('button', { name: 'Xác thực' }));
  expect(await screen.findByText(/Xác thực email hiện tại · Nhận mã tại/)).toHaveTextContent(current);
  expect(createEmailChallenge).toHaveBeenLastCalledWith('REGISTRATION', current);
  expect(screen.getByLabelText(/^Email hiện tại/)).toHaveValue(current);
  expect(screen.getByLabelText(/^Mã xác nhận email/)).toHaveValue('');
  createEmailChallenge.mockClear();
  await user.click(screen.getByRole('button', { name: 'Gửi lại mã' }));
  expect(createEmailChallenge).toHaveBeenCalledTimes(1);
  expect(createEmailChallenge).toHaveBeenLastCalledWith('REGISTRATION', current);
  await user.clear(screen.getByLabelText(/^Email hiện tại/));
  expect(screen.getByRole('button', { name: 'Gửi mã tới email mới' })).toBeEnabled();
  expect(screen.queryByLabelText(/^Mã xác nhận email/)).not.toBeInTheDocument();
});

it('refreshes queued delivery without sending another email', async () => {
  const user = userEvent.setup();
  const challenge = { id: 'queued', expiresAt: new Date(Date.now() + 600000).toISOString() };
  createEmailChallenge.mockClear().mockResolvedValueOnce({ ...challenge, deliveryStatus: 'QUEUED' });
  getEmailChallenge.mockResolvedValueOnce({ ...challenge, deliveryStatus: 'FAILED' });
  renderWithProviders(<AccountSecurity />);
  await user.click(screen.getByRole('button', { name: 'Đổi email' }));
  await user.type(screen.getByLabelText(/^Email mới/), 'a@example.com');
  await user.click(screen.getByRole('button', { name: 'Gửi mã tới email mới' }));
  await user.click(await screen.findByRole('button', { name: 'Kiểm tra trạng thái gửi' }));
  expect(await screen.findByText(/Gửi thất bại/)).toBeInTheDocument();
  expect(getEmailChallenge).toHaveBeenCalledWith('queued');
  expect(createEmailChallenge).toHaveBeenCalledTimes(1);
});

it('keeps the email challenge but clears passwords when switching panels', async () => {
  const user = userEvent.setup();
  createEmailChallenge.mockResolvedValueOnce({ id: 'sent', deliveryStatus: 'SENT', expiresAt: new Date().toISOString() });
  renderWithProviders(<AccountSecurity />, {
    authValue: makeAuthValue({ user: { id: 1, hasLocalPassword: true } }),
  });
  await user.click(screen.getByRole('button', { name: 'Đổi email' }));
  await user.type(screen.getByLabelText(/^Email mới/), 'a@example.com');
  await user.click(screen.getByRole('button', { name: 'Gửi mã tới email mới' }));
  await user.type(await screen.findByLabelText(/^Mật khẩu hiện tại/), 'example');
  await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
  expect(screen.queryByLabelText(/^Mã xác nhận email/)).not.toBeInTheDocument();
  expect(screen.getByLabelText(/^Mật khẩu hiện tại/)).toHaveValue('');
  await user.click(screen.getByRole('button', { name: 'Đổi email' }));
  expect(screen.getByLabelText(/^Mã xác nhận email/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/^Mật khẩu mới/)).not.toBeInTheDocument();
});

it('discards the verification challenge when the recipient changes', async () => {
  const user = userEvent.setup();
  createEmailChallenge.mockResolvedValueOnce({ id: 'challenge', expiresAt: new Date().toISOString() });
  renderWithProviders(<AccountSecurity />);
  await user.click(screen.getByRole('button', { name: /Đổi email/i }));
  const email = screen.getByLabelText(/^Email mới/i);
  await user.type(email, 'a@example.com');
  await user.click(screen.getByRole('button', { name: /Gửi mã tới email mới/i }));
  expect(await screen.findByLabelText(/^Mã xác nhận email/i)).toBeInTheDocument();
  await user.clear(email);
  expect(screen.queryByLabelText(/^Mã xác nhận email/i)).not.toBeInTheDocument();
});

it.each([
  ['LOGIN', 'để đăng nhập'],
  ['LINK', 'để liên kết'],
  ['REAUTH', 'tài khoản Google đã liên kết'],
  [null, 'Không thể xác minh tài khoản Google. Vui lòng thử lại.'],
])('explains an invalid Google identity for mode %s', async (mode, message) => {
  if (mode) {
    sessionStorage.setItem('googleFlow', JSON.stringify({ mode, expiresAt: new Date(Date.now() + 60000).toISOString() }));
  }
  renderWithProviders(<GoogleCallbackPage callback={{ failed: true, error: 'identity_invalid' }} />);
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(message);
  if (mode !== 'REAUTH') expect(alert).not.toHaveTextContent('đã liên kết');
  expect(sessionStorage.getItem('googleFlow')).toBeNull();
});

it('deduplicates Google exchange in StrictMode and discards a detached login on return', async () => {
  tokens.clear();
  const pending = Promise.withResolvers();
  exchangeGoogleCode.mockReturnValueOnce(pending.promise);
  const acceptSession = vi.fn();
  const authValue = makeAuthValue({ acceptSession });
  const callback = { code: 'C'.repeat(43) };
  sessionStorage.setItem('googleFlow', JSON.stringify({
    mode: 'LOGIN', verifier: 'v', expiresAt: new Date(Date.now() + 60000).toISOString(),
  }));
  const page = <StrictMode><GoogleCallbackPage callback={callback} /></StrictMode>;
  const first = renderWithProviders(page, { authValue });
  expect(exchangeGoogleCode).toHaveBeenCalledTimes(1);
  first.unmount();
  await act(async () => pending.resolve({
    headers: new Headers({ Authorization: 'Bearer canceled' }),
    data: { tokenType: 'Bearer', refreshToken: 'R'.repeat(43), accessTokenExpiresIn: 900,
      refreshTokenExpiresAt: new Date(Date.now() + 60000).toISOString() },
  }));
  renderWithProviders(page, { authValue });
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(acceptSession).not.toHaveBeenCalled();
  expect(tokens.getAccess()).toBeNull();
});

it('GoogleCallbackPage maps GOOGLE_CONNECTION_CONFLICT and GOOGLE_EMAIL_REQUIRED specifically', async () => {
  tokens.clear();
  tokens.setAccess('active-access');
  tokens.setRefresh('active-refresh', false);
  tokens.setSessionMarker('test-marker', false);
  const errConflict = Object.assign(new Error('Conflict'), { status: 409, code: 'GOOGLE_CONNECTION_CONFLICT' });
  exchangeGoogleCode.mockRejectedValueOnce(errConflict);
  sessionStorage.setItem('googleFlow', JSON.stringify({
    mode: 'LINK',
    verifier: 'v',
    sessionMarker: tokens.getSessionMarker(),
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  }));
  const first = renderWithProviders(<GoogleCallbackPage callback={{ code: 'D'.repeat(43) }} />);
  expect(await screen.findByText(/đã được liên kết với một tài khoản khác/i)).toBeInTheDocument();
  first.unmount();

  tokens.clear();
  const errEmail = Object.assign(new Error('Email required'), { status: 400, code: 'GOOGLE_EMAIL_REQUIRED' });
  exchangeGoogleCode.mockRejectedValueOnce(errEmail);
  sessionStorage.setItem('googleFlow', JSON.stringify({
    mode: 'LOGIN',
    verifier: 'v',
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  }));
  renderWithProviders(<GoogleCallbackPage callback={{ code: 'E'.repeat(43) }} />);
  expect(await screen.findByText(/chưa cung cấp địa chỉ email đã xác thực/i)).toBeInTheDocument();
});

it('AddressCard allows deleting default address, respects disableSetDefault, and AddressDeleteDialog uses outline emphasis', () => {
  const onDelete = vi.fn();
  renderWithProviders(
    <>
      <AddressCard
        address={{ id: 1, recipientName: 'An', recipientPhone: '0901234567', addressText: '123 Lê Lợi', isDefault: true }}
        onEdit={() => {}}
        onDelete={onDelete}
        onSetDefault={() => {}}
        isSettingDefault={false}
        disableSetDefault={true}
      />
      <AddressCard
        address={{ id: 2, recipientName: 'Bình', recipientPhone: '0907654321', addressText: '456 Hai Bà Trưng', isDefault: false }}
        onEdit={() => {}}
        onDelete={() => {}}
        onSetDefault={() => {}}
        isSettingDefault={false}
        disableSetDefault={true}
      />
      <AddressDeleteDialog
        open
        onClose={() => {}}
        onConfirm={() => {}}
        address={{ id: 1, recipientName: 'An', addressText: '123 Lê Lợi', isDefault: true }}
        isPending={false}
      />
    </>,
  );

  expect(screen.getAllByRole('button', { name: /^Xóa$/i })).toHaveLength(2);
  expect(screen.getByRole('button', { name: /Đặt làm địa chỉ mặc định/i })).toBeDisabled();
  const cancelBtn = screen.getByRole('button', { name: /^Hủy$/i });
  expect(cancelBtn).toHaveClass('button--outline');
  expect(cancelBtn).not.toHaveAttribute('variant');
});
