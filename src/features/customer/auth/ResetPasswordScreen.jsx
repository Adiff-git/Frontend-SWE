import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { tokens } from '../../../api/tokenStore';
import { resetPassword, setInitialPassword } from '../../../api/auth';
import useAuth from '../../../hooks/useAuth';
import Button from '../../../components/Button';
import PasswordField from './PasswordField';
import product from '../../../assets/auth/product.png';
import { passwordResetErrorMessage, validatePasswordReset } from './authValidation';
import { setAuthFlash } from './navigation';
import './AuthScreen.css';

function extractResetToken(search) {
  const raw = new URLSearchParams(search || '').get('token');
  const trimmed = (raw || '').trim();
  return trimmed.length > 0 && trimmed.length <= 200 ? trimmed : null;
}

function extractInitialToken(hash) {
  const values = new URLSearchParams(hash.slice(1)).getAll('token');
  return values.length === 1 && /^[A-Za-z0-9_-]{43,1024}$/.test(values[0]) ? values[0] : null;
}

export default function ResetPasswordScreen({ initialPassword = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const urlToken = initialPassword ? extractInitialToken(location.hash) : extractResetToken(location.search);
  const title = initialPassword ? 'Tạo mật khẩu' : 'Đặt lại mật khẩu';
  const [token, setToken] = useState(urlToken);
  const [linkKey, setLinkKey] = useState(location.key);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [completed, setCompleted] = useState(false);
  const [tokenInvalid, setTokenInvalid] = useState(() => !urlToken);

  const hasLink = initialPassword ? location.hash || new URLSearchParams(location.search).has('token') : urlToken;
  if (hasLink && (location.key !== linkKey || urlToken !== token)) {
    setLinkKey(location.key);
    setToken(urlToken);
    setCompleted(false);
    setNewPassword('');
    setConfirmPassword('');
    setTokenInvalid(!urlToken);
    setSubmitError(null);
    setErrors({});
  }

  // Keep the secret only in memory, including when a malformed link is opened.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (!params.has('token') && !(initialPassword && location.hash)) return;
    params.delete('token');
    const nextSearch = params.toString();
    const target = `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${initialPassword ? '' : location.hash}`;
    navigate(target, { replace: true, state: location.state });
  }, [initialPassword, location.pathname, location.search, location.hash, location.state, navigate]);

  const flow = useRef(0);
  useLayoutEffect(() => () => { flow.current += 1; }, [linkKey, token]);

  const mutation = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: ({ resetToken, password }) => initialPassword
      ? setInitialPassword(resetToken, password)
      : resetPassword(resetToken, password),
    onSuccess: async (_, request) => {
      if (request.flow !== flow.current) return;
      if (request.generation !== tokens.getGeneration()) {
        setCompleted(true);
        return;
      }
      // Backend revokes all sessions of the reset account; also revoke any other session on a shared browser.
      const flash = initialPassword ? 'passwordChanged' : 'passwordReset';
      setAuthFlash(flash);
      await logout().catch(() => {});
      if (request.flow !== flow.current) return;
      navigate('/login', { replace: true, state: { [flash]: true } });
    },
    onError: (failure, request) => {
      if (request.flow !== flow.current) return;
      if (failure.code === 'RESET_TOKEN_INVALID' || failure.code === 'INITIAL_PASSWORD_LINK_INVALID' || failure.status === 422) {
        setTokenInvalid(true);
        return;
      }
      const fieldErrs = {};
      if (failure.fieldErrors?.newPassword) {
        fieldErrs.newPassword = Array.isArray(failure.fieldErrors.newPassword)
          ? failure.fieldErrors.newPassword[0]
          : failure.fieldErrors.newPassword;
      }
      if (Object.keys(fieldErrs).length) setErrors(fieldErrs);
      setSubmitError(passwordResetErrorMessage(failure, initialPassword));
    },
    onSettled: (_data, _error, request) => {
      if (request.flow !== flow.current) return;
      setNewPassword('');
      setConfirmPassword('');
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    if (mutation.isPending || !token || tokenInvalid) return;
    setSubmitError(null);
    const validation = validatePasswordReset({ newPassword, confirmPassword });
    setErrors(validation);
    if (Object.keys(validation).length) return;
    mutation.mutate({ flow: flow.current, generation: tokens.getGeneration(), resetToken: token, password: newPassword });
  }

  return (
    <section className="auth-screen" aria-label={title}>
      <aside className="auth-screen__context" aria-label="Bảo mật tài khoản">
        <h2 className="auth-screen__headline">
          Tạo mật khẩu mới.<br />Bảo vệ tài khoản của bạn.
        </h2>
        <div className="auth-screen__product">
          <img src={product} alt="iPhone màu bạc" />
        </div>
        <div className="auth-screen__divider" />
      </aside>

      <div className="auth-form">
        <p className="auth-form__eyebrow">{title.toUpperCase()}</p>

        {completed ? (
          <>
            <h1 role="status">{initialPassword ? 'Đã tạo mật khẩu' : 'Đã đặt lại mật khẩu'}</h1>
            <Link to="/">Về trang chủ</Link>
          </>
        ) : tokenInvalid ? (
          <>
            <h1>Liên kết không còn hiệu lực</h1>
            <div className="auth-form__notice" role="alert">
              <strong>Không thể sử dụng liên kết này</strong>
              <p>
                {initialPassword
                  ? 'Liên kết tạo mật khẩu không hợp lệ hoặc đã hết hạn. Đăng nhập và yêu cầu liên kết mới trong phần bảo mật tài khoản.'
                  : 'Liên kết đặt lại mật khẩu bị thiếu, không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới.'}
              </p>
            </div>
            <div className="auth-form__actions">
              <Link className="button button--solid button--brand button--default auth-form__link-btn" to={initialPassword ? "/profile/info" : "/forgot-password"}>
                Yêu cầu liên kết mới
              </Link>
              <Link className="auth-form__continue" to="/login">
                Quay lại đăng nhập
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1>{initialPassword ? 'Tạo mật khẩu đăng nhập' : 'Đặt mật khẩu mới'}</h1>
            <p className="auth-form__description">
              Sau khi cập nhật, tất cả phiên đăng nhập hiện có sẽ được đăng xuất để đảm bảo an toàn.
            </p>
            <form className="auth-form__fields" onSubmit={handleSubmit} noValidate aria-busy={mutation.isPending}>
              <PasswordField
                name="newPassword"
                label="Mật khẩu mới"
                placeholder="••••••••"
                autoComplete="new-password"
                required
                hint="Tối thiểu 8 ký tự, tối đa 72 byte UTF-8."
                value={newPassword}
                error={errors.newPassword}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  setErrors((prev) => ({ ...prev, newPassword: undefined }));
                  setSubmitError(null);
                }}
              />
              <PasswordField
                name="confirmPassword"
                label="Xác nhận mật khẩu mới"
                placeholder="••••••••"
                autoComplete="new-password"
                required
                value={confirmPassword}
                error={errors.confirmPassword}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  setSubmitError(null);
                }}
              />
              {submitError && (
                <div className="auth-form__notice" role="alert">
                  <strong>{initialPassword ? 'Chưa thể tạo mật khẩu' : 'Chưa thể đặt lại mật khẩu'}</strong>
                  <p>{submitError}</p>
                </div>
              )}
              <Button type="submit" loading={mutation.isPending}>
                {mutation.isPending ? 'Đang cập nhật…' : initialPassword ? 'Tạo mật khẩu' : 'Cập nhật mật khẩu'}
              </Button>
            </form>
          </>
        )}

        <p className="auth-form__switch">
          Cần quay lại trang đăng nhập?
          <Link to="/login">Đăng nhập</Link>
        </p>
        <div className="auth-form__divider" />
      </div>
    </section>
  );
}
