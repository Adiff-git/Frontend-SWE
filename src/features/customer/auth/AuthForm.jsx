import { useEffect, useRef, useState } from 'react';
import useAutoDismiss from '../../../hooks/useAutoDismiss.js';
import { Link, useLocation } from 'react-router-dom';
import Button from '../../../components/Button';
import FormField from '../../../components/FormField';
import PasswordField from './PasswordField';
import { clearAuthFlash, peekAuthFlash } from './navigation';
import useAuthForm from './useAuthForm';
import googleIcon from '../../../assets/auth/google.svg';
import circleCheckIcon from '../../../assets/account/circle-check.svg';

function readFlashFromState(state, signup) {
  if (signup || !state) return null;
  if (state.loggedOut) return 'loggedOut';
  if (state.passwordChanged) return 'passwordChanged';
  if (state.passwordReset) return 'passwordReset';
  if (state.accountDeactivated) return 'accountDeactivated';
  if (state.sessionExpired) return 'sessionExpired';
  return null;
}

const FLASH_KEYS = ['loggedOut', 'passwordChanged', 'passwordReset', 'accountDeactivated', 'sessionExpired'];

function stripFlashState(state) {
  if (!state || typeof state !== 'object') return { hasFlash: false, rest: state };
  let hasFlash = false;
  const rest = {};
  for (const [k, v] of Object.entries(state)) {
    if (FLASH_KEYS.includes(k)) {
      if (v) hasFlash = true;
    } else {
      rest[k] = v;
    }
  }
  return { hasFlash, rest: Object.keys(rest).length ? rest : null };
}

function AuthForm({ signup, destination }) {
  const form = useAuthForm(signup, destination);
  const location = useLocation();
  const successHeading = useRef(null);

  const incomingFlash = readFlashFromState(location.state, signup) || (!signup ? peekAuthFlash() : null);
  const [flashMessage, setFlashMessage] = useState(incomingFlash);
  const [prevIncomingFlash, setPrevIncomingFlash] = useState(incomingFlash);
  if (incomingFlash !== prevIncomingFlash) {
    setPrevIncomingFlash(incomingFlash);
    if (incomingFlash) setFlashMessage(incomingFlash);
  }

  useEffect(() => {
    if (!flashMessage) return;

    // Strip only flash keys from history.state.usr while preserving React Router's
    // { key, idx } and usr.from/intent, without triggering a competing navigate().
    try {
      const current = window.history.state;
      if (current && typeof current === 'object' && current.usr && typeof current.usr === 'object') {
        const { hasFlash, rest } = stripFlashState(current.usr);
        if (hasFlash) {
          window.history.replaceState({ ...current, usr: rest }, '');
        }
      }
    } catch {
      // ignore
    }
    const clearTimer = setTimeout(() => {
      clearAuthFlash();
    }, 1000);
    return () => clearTimeout(clearTimer);
  }, [flashMessage]);

  useAutoDismiss({
    notice: flashMessage,
    onDismiss: () => {
      clearAuthFlash();
      setFlashMessage(null);
    },
    ignoreSelector: '.auth-form__notice--logged-out, .auth-form__notice--warning',
    interactionEvent: 'click',
  });

  useEffect(() => {
    if (form.authenticated) successHeading.current?.focus();
  }, [form.authenticated]);

  const title = signup ? 'Tạo tài khoản' : 'Đăng nhập';
  const fieldProps = (name) => ({
    name,
    value: form.values[name],
    error: form.errors[name],
    onChange: form.change,
    onBlur: form.blur,
    disabled: form.pending,
  });

  if (form.authenticated) {
    return (
      <div className="auth-form auth-form--success">
        <div className="auth-form__notice auth-form__notice--success" role="status">
          <h1 ref={successHeading} tabIndex={-1}>
            {signup ? 'Tạo tài khoản thành công' : 'Đăng nhập thành công'}
          </h1>
          {!form.completionError && <p>Đang chuyển hướng…</p>}
          {form.completionError && <p role="alert">{form.completionError}</p>}
        </div>
        {form.completionError && (
          <Button onClick={form.retryProfile} loading={form.pending}>
            {signup ? 'Thử lưu tên lại' : 'Thử tải lại hồ sơ'}
          </Button>
        )}
        <Link
          className="auth-form__continue"
          to={destination}
          onClick={form.finishCompletion}
        >
          {destination === '/' ? 'Tiếp tục mua sắm' : 'Tiếp tục'}
        </Link>
      </div>
    );
  }

  return (
    <div className="auth-form">
      {!signup && <p className="auth-form__eyebrow">CHÀO MỪNG TRỞ LẠI</p>}
      <h1>{title}</h1>
      {flashMessage === 'loggedOut' && (
        <div className="auth-form__notice auth-form__notice--logged-out" role="status">
          <img src={circleCheckIcon} alt="" width="18" height="18" />
          <span>Bạn đã đăng xuất thành công.</span>
        </div>
      )}
      {flashMessage === 'passwordChanged' && (
        <div className="auth-form__notice auth-form__notice--logged-out" role="status">
          <img src={circleCheckIcon} alt="" width="18" height="18" />
          <span>Mật khẩu đã cập nhật. Vui lòng đăng nhập lại.</span>
        </div>
      )}
      {flashMessage === 'passwordReset' && (
        <div className="auth-form__notice auth-form__notice--logged-out" role="status">
          <img src={circleCheckIcon} alt="" width="18" height="18" />
          <span>Mật khẩu đã được đặt lại. Vui lòng đăng nhập bằng mật khẩu mới.</span>
        </div>
      )}
      {flashMessage === 'accountDeactivated' && (
        <div className="auth-form__notice auth-form__notice--logged-out" role="status">
          <img src={circleCheckIcon} alt="" width="18" height="18" />
          <span>Tài khoản đã được vô hiệu hóa. Bạn có thể đăng nhập lại bằng mật khẩu để khôi phục trước khi dữ liệu tài khoản bị xóa.</span>
        </div>
      )}
      {flashMessage === 'sessionExpired' && (
        <div className="auth-form__notice auth-form__notice--warning" role="status">
          <span>Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.</span>
        </div>
      )}
      <form
        className={`auth-form__fields${signup ? ' auth-form__fields--signup' : ''}`}
        onSubmit={form.submit}
        noValidate
        aria-busy={form.pending}
      >
        {signup && (
          <FormField
            {...fieldProps('displayName')}
            label="Tên hiển thị (tùy chọn)"
            placeholder="Nguyễn Tuấn Anh"
            autoComplete="nickname"
          />
        )}
        <FormField
          {...fieldProps('email')}
          label={signup ? 'Email' : 'Email hoặc tên đăng nhập'}
          placeholder={signup ? 'bạn@example.com' : 'Nhập email hoặc tên đăng nhập'}
          type={signup ? 'email' : 'text'}
          autoComplete={signup ? 'email' : 'username'}
          autoCapitalize="none"
          spellCheck={false}
          required
          hint={signup ? 'Ví dụ: bạn@example.com' : undefined}
        />
        <PasswordField
          {...fieldProps('password')}
          label="Mật khẩu"
          placeholder={signup ? '••••••••' : 'Nhập mật khẩu'}
          required
          autoComplete={signup ? 'new-password' : 'current-password'}
          hint={signup ? 'Tối thiểu 8 ký tự.' : undefined}
        />
        {signup && (
          <PasswordField
            {...fieldProps('confirmPassword')}
            label="Xác nhận mật khẩu"
            placeholder="••••••••"
            required
            autoComplete="new-password"
          />
        )}
        {!signup && (
          <div className="auth-form__row">
            <label className="auth-form__remember">
              <input
                type="checkbox"
                name="remember"
                checked={form.values.remember}
                onChange={form.change}
                disabled={form.pending}
              />
              Ghi nhớ
            </label>
            <Link className="auth-form__forgot" to="/forgot-password">
              Quên mật khẩu?
            </Link>
          </div>
        )}
        {form.error && (
          <div className="auth-form__notice" role="alert">
            <strong>{signup ? 'Chưa thể đăng ký' : 'Không thể đăng nhập'}</strong>
            <p>{form.error}</p>
          </div>
        )}
        <Button type="submit" loading={form.pending}>
          {form.pending ? 'Đang xử lý…' : signup ? 'Đăng ký' : 'Đăng nhập'}
        </Button>
        <button
          type="button"
          className="auth-form__google-btn"
          disabled={form.pending}
          onClick={form.google}
        >
          <img src={googleIcon} alt="" width="18" height="18" />
          <span>{signup ? 'Tiếp tục bằng Google' : 'Đăng nhập bằng Google'}</span>
        </button>
        <span className="auth-form__live" role="status">
          {form.pending ? 'Đang xử lý yêu cầu. Vui lòng chờ.' : ''}
        </span>
      </form>
      <p className="auth-form__switch">
        {signup ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
        <Link to={signup ? '/login' : '/signup'} state={{ from: destination }}>
          {signup ? 'Đăng nhập' : 'Đăng ký'}
        </Link>
      </p>
      <div className="auth-form__divider" />
    </div>
  );
}

export default AuthForm;
