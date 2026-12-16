import { describe, expect, it, vi, beforeEach } from 'vitest';
import { StrictMode } from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { makeAuthValue } from '../mocks/authFixtures.js';
import ForgotPasswordScreen from '../../src/features/customer/auth/ForgotPasswordScreen.jsx';
import ResetPasswordScreen from '../../src/features/customer/auth/ResetPasswordScreen.jsx';
import { tokens } from '../../src/api/tokenStore';
import GoogleCallbackPage from '../../src/pages/Auth/GoogleCallbackPage';
import { exchangeGoogleCode } from '../../src/api/identity';

vi.mock('../../src/api/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    deactivateAccount: vi.fn(),
    changePassword: vi.fn(),
  };
});

vi.mock('../../src/api/identity', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createEmailChallenge: vi.fn(),
    exchangeGoogleCode: vi.fn(),
    getGoogleConnection: vi.fn().mockResolvedValue({ connected: false, linkedAt: null }),
  };
});

import { requestPasswordReset, resetPassword } from '../../src/api/auth';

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
