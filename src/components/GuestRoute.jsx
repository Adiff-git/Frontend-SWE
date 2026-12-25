import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import { getSafeReturnDestination, isLiveAdminEnabled } from '../features/customer/auth/navigation';
import Button from './Button';
import './ProtectedRoute.css';

export default function GuestRoute() {
  const { status, error, isCompletingAuth, retryBootstrap, logout } = useAuth();
  const location = useLocation();

  if (isCompletingAuth) return <Outlet />;

  if (status === 'checking') {
    return (
      <div className="route-guard route-guard--loading" role="status" aria-live="polite">
        <div className="route-guard__spinner" aria-hidden="true" />
        <p>Đang tải…</p>
      </div>
    );
  }

  if (status === 'error') {
    const isForbidden = error?.type === 'forbidden' || error?.status === 403;
    const needsReauth = error?.code === 'SESSION_RECOVERY_REQUIRED';
    const safeDestination = getSafeReturnDestination(
      location.state?.intent || location.state?.from,
      location.search,
    );
    if (isForbidden && (safeDestination === '/admin' || safeDestination.startsWith('/admin/'))) {
      return <Navigate to={safeDestination} replace />;
    }
    return (
      <div className="route-guard route-guard--error" role="alert">
        <div className="route-guard__card">
          <h2>
            {isForbidden
              ? 'Phiên đăng nhập bị giới hạn'
              : needsReauth
                ? 'Cần xác nhận lại phiên đăng nhập'
                : 'Không thể kết nối đến máy chủ'}
          </h2>
          <p>
            {isForbidden
              ? 'Tài khoản của bạn bị hạn chế quyền truy cập thông tin hồ sơ khách hàng.'
              : error?.message || 'Đã xảy ra lỗi trong quá trình xác thực phiên đăng nhập.'}
          </p>
          <div className="route-guard__actions">
            {isForbidden && isLiveAdminEnabled() && (
              <Link className="admin-link-button" to="/admin">Vào trang quản trị</Link>
            )}
            {!isForbidden && !needsReauth && <Button onClick={retryBootstrap}>Thử lại</Button>}
            <Button emphasis={needsReauth ? 'solid' : 'outline'} onClick={logout}>
              {needsReauth ? 'Đăng nhập lại' : 'Đăng nhập tài khoản khác'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'authenticated') {
    // If user is currently viewing the post-signup/login completion screen, allow form to stay mounted
    if (isCompletingAuth) {
      return <Outlet />;
    }
    const safeDestination = getSafeReturnDestination(
      location.state?.intent || location.state?.from,
      location.search,
    );
    return <Navigate to={safeDestination} replace />;
  }

  return <Outlet />;
}

