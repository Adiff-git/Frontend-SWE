import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { commitSession } from '../../api/auth';
import useAuth from '../../hooks/useAuth';
import { finishGoogle } from '../../features/customer/auth/googleFlow';
import { isLiveAdminEnabled } from '../../features/customer/auth/navigation';

function googleCallbackErrorMessage(failure) {
  if (failure?.code === 'GOOGLE_CALLBACK_CANCELLED') {
    return 'Bạn đã hủy xác thực Google.';
  }
  if (failure?.code === 'GOOGLE_CALLBACK_PROVIDER_UNAVAILABLE') {
    return 'Không thể kết nối tới Google lúc này. Vui lòng thử lại sau.';
  }
  if (failure?.code === 'GOOGLE_CALLBACK_IDENTITY_INVALID') {
    switch (failure.data?.mode) {
      case 'LOGIN':
        return 'Không thể xác minh tài khoản Google để đăng nhập. Vui lòng đăng nhập lại.';
      case 'LINK':
        return 'Không thể xác minh tài khoản Google để liên kết. Hãy thử liên kết lại trong hồ sơ.';
      case 'REAUTH':
        return 'Google chưa xác nhận lại phiên đăng nhập. Hãy thử lại bằng tài khoản Google đã liên kết.';
      default:
        return 'Không thể xác minh tài khoản Google. Vui lòng thử lại.';
    }
  }
  if (failure?.code === 'HANDOFF_INVALID' || failure?.code === 'GOOGLE_ATTEMPT_INVALID') {
    return 'Tài khoản Google vừa chọn không khớp với tài khoản hiện tại hoặc phiên xác thực đã hết hạn. Vui lòng thử lại.';
  }
  if (failure?.code === 'PASSWORD_ALREADY_SET') {
    return 'Tài khoản này đã có mật khẩu đăng nhập.';
  }
  if (failure?.code === 'PASSWORD_REQUIRED') {
    return 'Tài khoản này đã có mật khẩu. Vui lòng xác thực bằng mật khẩu hiện tại trong hồ sơ.';
  }
  if (failure?.code === 'ACCOUNT_CONNECTION_REQUIRED') {
    return 'Email đã thuộc một tài khoản khác. Hãy đăng nhập tài khoản đó rồi liên kết Google trong hồ sơ.';
  }
  if (failure?.code === 'GOOGLE_CONNECTION_CONFLICT') {
    return 'Tài khoản Google này đã được liên kết với một tài khoản khác hoặc tài khoản hiện tại đã liên kết Google.';
  }
  if (failure?.code === 'GOOGLE_EMAIL_REQUIRED') {
    return 'Tài khoản Google chưa cung cấp địa chỉ email đã xác thực để đăng nhập.';
  }
  if (failure?.code === 'ACCOUNT_UNAVAILABLE') {
    return 'Tài khoản này đang tạm khóa hoặc vô hiệu hóa. Nếu bạn đã tự vô hiệu hóa, hãy đăng nhập bằng mật khẩu để khôi phục.';
  }
  if (failure?.code === 'SESSION_CHANGED') {
    return 'Phiên xác thực đã thay đổi trong lúc chuyển hướng. Vui lòng thử lại.';
  }
  if (failure?.code === 'RATE_LIMITED' || failure?.status === 429) {
    return 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.';
  }
  return 'Chưa hoàn tất xác thực Google. Nếu kết quả bị gián đoạn, hãy kiểm tra trạng thái tài khoản trước khi thử lại.';
}

export default function GoogleCallbackPage({ callback }) {
  const { acceptSession } = useAuth();
  const exchange = useRef(null);
  const navigate = useNavigate();
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    // StrictMode replays effects on this mount. Never share credentials across mounts.
    if (exchange.current?.callback !== callback || !exchange.current) {
      exchange.current = { callback, promise: finishGoogle(callback) };
    }
    exchange.current.promise
      .then(async (result) => {
        if (!active) return;
        let destination = result.destination;
        if (result.login) {
          const { response, remember, generation } = result.login;
          const accepted = await acceptSession(commitSession(response, remember, generation));
          if (!active) return;
          if (accepted?.profileError?.status === 403 && isLiveAdminEnabled()) {
            destination =
              destination === '/admin' || destination.startsWith('/admin/')
                ? destination
                : '/admin';
          }
        }
        if (active) navigate(destination, { replace: true });
      })
      .catch((failure) => {
        if (active) setError(googleCallbackErrorMessage(failure));
      });
    return () => {
      active = false;
    };
  }, [callback, acceptSession, navigate]);

  return (
    <main className="route-guard">
      <div className="route-guard__card">
        <h1>Xác thực Google</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <div className="route-guard__actions">
              <Link className="button button--solid button--brand button--compact" to="/login">
                Đăng nhập
              </Link>
              <Link className="button button--outline button--brand button--compact" to="/profile/info">
                Về hồ sơ
              </Link>
            </div>
          </>
        ) : (
          <p role="status">Đang hoàn tất xác thực…</p>
        )}
      </div>
    </main>
  );
}
