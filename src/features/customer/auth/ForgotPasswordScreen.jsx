import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { requestPasswordReset } from '../../../api/auth';
import Button from '../../../components/Button';
import FormField from '../../../components/FormField';
import product from '../../../assets/auth/product.png';
import circleCheckIcon from '../../../assets/account/circle-check.svg';
import { passwordResetErrorMessage, validatePasswordResetRequest } from './authValidation';
import './AuthScreen.css';

const RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [submittedEmail, setSubmittedEmail] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const statusHeadingRef = useRef(null);
  const flowGenRef = useRef(0);

  useEffect(() => {
    return () => {
      flowGenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const mutation = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async ({ targetEmail, gen }) => {
      await requestPasswordReset(targetEmail);
      return { targetEmail, gen };
    },
    onSuccess: ({ targetEmail, gen }) => {
      if (flowGenRef.current !== gen) return;
      setSubmitError(null);
      setSubmittedEmail(targetEmail);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      requestAnimationFrame(() => statusHeadingRef.current?.focus());
    },
    onError: (failure, variables) => {
      if (flowGenRef.current !== variables?.gen) return;
      const serverEmailError = failure.fieldErrors?.email;
      if (serverEmailError) {
        setFieldError(Array.isArray(serverEmailError) ? serverEmailError[0] : serverEmailError);
      }
      setSubmitError(passwordResetErrorMessage(failure));
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    if (mutation.isPending) return;
    setSubmitError(null);
    const trimmed = email.trim();
    const err = validatePasswordResetRequest(trimmed);
    setFieldError(err);
    if (err) return;
    mutation.mutate({ targetEmail: trimmed, gen: flowGenRef.current });
  }

  function handleResend() {
    if (mutation.isPending || cooldown > 0 || !submittedEmail) return;
    setSubmitError(null);
    mutation.mutate({ targetEmail: submittedEmail, gen: flowGenRef.current });
  }

  function handleChangeEmail() {
    if (mutation.isPending) return;
    flowGenRef.current += 1;
    setSubmittedEmail(null);
    setSubmitError(null);
    setFieldError(null);
  }

  return (
    <section className="auth-screen" aria-label="Quên mật khẩu">
      <aside className="auth-screen__context" aria-label="Ngữ cảnh khôi phục mật khẩu">
        <h2 className="auth-screen__headline">
          Khôi phục quyền truy cập.<br />An toàn chỉ trong vài bước.
        </h2>
        <div className="auth-screen__product">
          <img src={product} alt="iPhone màu bạc" />
        </div>
        <div className="auth-screen__divider" />
      </aside>

      <div className="auth-form">
        <p className="auth-form__eyebrow">KHÔI PHỤC MẬT KHẨU</p>

        {submittedEmail ? (
          <>
            <h1 ref={statusHeadingRef} tabIndex={-1}>Kiểm tra hộp thư của bạn</h1>
            <div className="auth-form__notice auth-form__notice--logged-out" role="status">
              <img src={circleCheckIcon} alt="" width="18" height="18" />
              <span>Yêu cầu đặt lại mật khẩu đã được ghi nhận.</span>
            </div>
            <p className="auth-form__description">
              Nếu <strong>{submittedEmail}</strong> là email đã xác thực của tài khoản đang hoạt động và đã có mật khẩu, chúng tôi sẽ gửi
              liên kết đặt lại mật khẩu có thời hạn. Vui lòng kiểm tra cả hộp thư
              đến và thư rác.
            </p>
            {submitError && (
              <div className="auth-form__notice" role="alert">
                <strong>Không thể gửi lại yêu cầu</strong>
                <p>{submitError}</p>
              </div>
            )}
            <div className="auth-form__actions">
              <Button
                type="button"
                emphasis="outline"
                loading={mutation.isPending}
                disabled={mutation.isPending || cooldown > 0}
                onClick={handleResend}
              >
                {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại liên kết'}
              </Button>
              <button
                type="button"
                className="auth-form__text-btn"
                disabled={mutation.isPending}
                onClick={handleChangeEmail}
              >
                Dùng địa chỉ email khác
              </button>
            </div>
          </>
        ) : (
          <>
            <h1>Quên mật khẩu</h1>
            <p className="auth-form__description">
              Nhập địa chỉ email gắn với tài khoản của bạn. Chúng tôi sẽ gửi liên kết đặt lại mật khẩu qua email.
            </p>
            <form className="auth-form__fields" onSubmit={handleSubmit} noValidate aria-busy={mutation.isPending}>
              <FormField
                name="email"
                label="Email"
                type="email"
                placeholder="bạn@example.com"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                error={fieldError}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldError(null);
                  setSubmitError(null);
                }}
              />
              {submitError && (
                <div className="auth-form__notice" role="alert">
                  <strong>Không thể gửi yêu cầu</strong>
                  <p>{submitError}</p>
                </div>
              )}
              <Button type="submit" loading={mutation.isPending}>
                {mutation.isPending ? 'Đang gửi yêu cầu…' : 'Gửi liên kết đặt lại mật khẩu'}
              </Button>
            </form>
          </>
        )}

        <p className="auth-form__switch">
          Đã nhớ lại mật khẩu?
          <Link to="/login">Quay lại đăng nhập</Link>
        </p>
        <div className="auth-form__divider" />
      </div>
    </section>
  );
}
