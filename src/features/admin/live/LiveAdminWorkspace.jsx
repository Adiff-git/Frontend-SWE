import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { listAdminProducts } from '../../../api/adminCatalog';
import { ApiError } from '../../../api/client';
import Button from '../../../components/Button';
import useAuth from '../../../hooks/useAuth';
import useLogoutConfirmation from '../../customer/account/useLogoutConfirmation';
import { asset } from '../adminAssets';
import { Empty, Icon } from '../shared';
import '../admin.css';
import { isLiveStoreSettingsEnabled } from './liveCapabilities';
import { LiveAdminContext } from './liveAdminContext';
import LiveCancellationRequestsScreen from './LiveCancellationRequestsScreen';
import LiveInventoryScreen from './LiveInventoryScreen';
import LiveCustomersScreen from './LiveCustomersScreen';
import LiveOrdersScreen from './LiveOrdersScreen';
import LiveProductEditor from './LiveProductEditor';
import LiveProductOverviewScreen from './LiveProductOverviewScreen';
import LiveProductsScreen from './LiveProductsScreen';
import LiveSettingsScreen from './LiveSettingsScreen';
import { AdminErrorAlert, LivePendingScreen } from './LiveShared';
import LiveStatisticsScreen from './LiveStatisticsScreen';
import LiveTaxonomyScreen from './LiveTaxonomyScreen';
import LiveVouchersScreen from './LiveVouchersScreen';

const LIVE_NAVIGATION = [
  ['products', 'Sản phẩm', 'products'],
  ['inventory', 'Tồn kho', 'products'],
  ['categories', 'Danh mục', 'categories'],
  ['brands', 'Thương hiệu', 'brands'],
  ['statistics', 'Thống kê', 'statistics'],
  ['orders', 'Đơn hàng', 'orders'],
  ['cancellation-requests', 'Yêu cầu hủy', 'orders'],
  ['customers', 'Khách hàng', 'customers'],
  ['promotions', 'Khuyến mãi', 'promotions'],
  ['settings', 'Cài đặt cửa hàng', 'settings'],
];

const DRAWER_FOCUSABLE =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getInitials(user) {
  const name = (user?.displayName || user?.username || 'AD').trim();
  const parts = name.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function isValidAdminProbeResponse(res) {
  return Boolean(
    res &&
      typeof res === 'object' &&
      Array.isArray(res.items) &&
      typeof res.totalItems === 'number' &&
      typeof res.page === 'number' &&
      typeof res.size === 'number',
  );
}

function LiveWorkspaceShell({ user }) {
  const { requestLogout } = useLogoutConfirmation();
  const { pathname } = useLocation();
  const [notice, setNotice] = useState('');
  const [menu, setMenu] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );
  const menuRef = useRef(null);
  const menuButton = useRef(null);
  const restoreFocusRef = useRef(false);

  const storeSettingsEnabled = isLiveStoreSettingsEnabled();
  const navItems = storeSettingsEnabled
    ? LIVE_NAVIGATION
    : LIVE_NAVIGATION.filter(([key]) => key !== 'settings');

  const active = LIVE_NAVIGATION.find(([key]) => pathname.includes(`/admin/${key}`))?.[1] || 'Quản trị';

  const notify = useCallback((message) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(max-width: 1023px)');
    const onResize = (e) => {
      setIsMobile(e.matches);
      if (!e.matches) setMenu(false);
    };
    mq.addEventListener('change', onResize);
    return () => mq.removeEventListener('change', onResize);
  }, []);

  useEffect(() => {
    if (!menu) {
      if (restoreFocusRef.current) {
        restoreFocusRef.current = false;
        menuButton.current?.focus();
      }
      return undefined;
    }
    const focusables = menuRef.current?.querySelectorAll(DRAWER_FOCUSABLE);
    focusables?.[0]?.focus();
    const handler = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        restoreFocusRef.current = true;
        setMenu(false);
        return;
      }
      if (e.key === 'Tab') {
        const list = menuRef.current?.querySelectorAll(DRAWER_FOCUSABLE);
        if (!list || list.length === 0) {
          e.preventDefault();
          return;
        }
        const first = list[0];
        const last = list[list.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !menuRef.current?.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !menuRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [menu]);

  const closeMenu = () => {
    restoreFocusRef.current = true;
    setMenu(false);
  };

  return (
    <LiveAdminContext.Provider value={{ notice, setNotice, notify }}>
      <div className="admin-app">
        <a className="admin-skip" href="#admin-main">Đến nội dung chính</a>
        {menu && (
          <button
            type="button"
            tabIndex={-1}
            className="admin-nav-backdrop"
            aria-label="Đóng điều hướng"
            onClick={closeMenu}
          />
        )}
        <aside
          className={`admin-sidebar${menu ? ' admin-sidebar--open' : ''}`}
          ref={menuRef}
          aria-label="Điều hướng quản trị"
          inert={isMobile && !menu ? true : undefined}
          aria-hidden={isMobile && !menu ? true : undefined}
        >
          <Link to="/admin/products" className="admin-logo" onClick={() => setMenu(false)}>
            <span className="admin-logo-mark"><img src={asset('e2594.png')} alt="Chạm Tech" /></span>
          </Link>
          <nav>
            {navItems.map(([key, label, iconName]) => (
              <NavLink key={key} to={`/admin/${key}`} onClick={() => setMenu(false)}>
                <Icon name={iconName} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="admin-workspace-note">
            <Link to="/">Xem cửa hàng</Link>
          </div>
        </aside>

        <div className="admin-workspace" inert={menu || undefined}>
          <header className="admin-header">
            <button
              type="button"
              className="admin-menu-button"
              ref={menuButton}
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              aria-label="Mở điều hướng"
            >
              Menu
            </button>
            <span>Quản trị <span aria-hidden="true">/</span> {active}</span>
            <div className="admin-identity">
              <span className="admin-avatar">{getInitials(user)}</span>
              <div>
                <strong>{user?.displayName || user?.username}</strong>
                <small>Quản trị viên (API thật)</small>
              </div>
              <Button type="button" size="compact" emphasis="outline" onClick={requestLogout}>
                Đăng xuất
              </Button>
            </div>
          </header>

          <main id="admin-main" className="admin-main" tabIndex={-1}>
            <Routes>
              <Route index element={<Navigate to="products" replace />} />
              <Route path="products" element={<LiveProductsScreen />} />
              <Route path="products/new" element={<LiveProductEditor key="new" />} />
              <Route path="products/:productId/edit" element={<LiveProductEditor key={pathname} />} />
              <Route path="inventory" element={<LiveInventoryScreen />} />
              <Route path="categories" element={<LiveTaxonomyScreen kind="categories" key="categories" />} />
              <Route path="brands" element={<LiveTaxonomyScreen kind="brands" key="brands" />} />
              <Route path="statistics" element={<LiveStatisticsScreen />} />
              <Route path="orders" element={<LiveOrdersScreen />} />
              <Route path="orders/:orderId" element={<LiveOrdersScreen />} />
              <Route path="cancellation-requests" element={<LiveCancellationRequestsScreen />} />
              <Route path="customers" element={<LiveCustomersScreen />} />
              <Route path="customers/:customerId" element={<LiveCustomersScreen />} />
              <Route path="promotions" element={<LiveVouchersScreen />} />
              <Route path="promotions/new" element={<LiveVouchersScreen create />} />
              <Route path="promotions/:voucherId/edit" element={<LiveVouchersScreen key={pathname} />} />
              <Route
                path="settings"
                element={
                  storeSettingsEnabled ? (
                    <LiveSettingsScreen />
                  ) : (
                    <LivePendingScreen
                      title="Cài đặt cửa hàng"
                      contractNote="API Cài đặt cửa hàng (/api/admin/store-settings) chưa được bật trên môi trường backend hiện tại. Hãy triển khai backend hỗ trợ StoreSettings và bật cờ VITE_ADMIN_STORE_SETTINGS_ENABLED=true."
                    />
                  )
                }
              />
              <Route path="products/overview" element={<LiveProductOverviewScreen />} />
              <Route path="products/import" element={<LivePendingScreen title="Nhập CSV sản phẩm" />} />
              <Route
                path="*"
                element={
                  <Empty title="Không tìm thấy màn hình" description="Chọn một mục trong điều hướng hoặc quay về danh sách sản phẩm.">
                    <Link className="admin-text-link" to="/admin/products">Quay về sản phẩm</Link>
                  </Empty>
                }
              />
            </Routes>
          </main>
        </div>

        <div className="admin-notification" role="status" aria-live="polite">
          {notice && (
            <div>
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice('')} aria-label="Đóng thông báo">Đóng</button>
            </div>
          )}
        </div>
      </div>
    </LiveAdminContext.Provider>
  );
}

export default function LiveAdminWorkspace() {
  const { user, status, error, generation, retryBootstrap, logout } = useAuth();
  const location = useLocation();
  const canProbeAdmin =
    status === 'authenticated' || (status === 'error' && error?.status === 403);

  const probeQuery = useQuery({
    queryKey: ['admin', 'access', generation],
    queryFn: async ({ signal }) => {
      const res = await listAdminProducts({ page: 0, size: 1 }, { signal, expectedStatus: 200 });
      if (!isValidAdminProbeResponse(res)) {
        throw new ApiError(502, 'Phản hồi kiểm tra quyền quản trị không đúng định dạng.', {
          code: 'CONTRACT_MISMATCH',
        });
      }
      return res;
    },
    enabled: canProbeAdmin,
    retry: false,
    staleTime: 60 * 1000,
  });

  if (status === 'checking') {
    return (
      <div className="route-guard route-guard--loading" role="status" aria-live="polite">
        <div className="route-guard__spinner" aria-hidden="true" />
        <p>Đang kiểm tra phiên đăng nhập…</p>
      </div>
    );
  }

  if (status === 'guest') {
    return (
      <div className="route-guard" role="alert">
        <div className="route-guard__card">
          <h2>Yêu cầu đăng nhập quản trị viên</h2>
          <p>Khu vực quản trị kết nối API thật yêu cầu tài khoản có quyền ROLE_ADMIN.</p>
          <div className="route-guard__actions">
            <Link className="admin-link-button" to="/login" state={{ from: location }}>
              Đăng nhập
            </Link>
            <Link className="admin-link-button admin-link-button--outline" to="/">Về trang chủ</Link>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'error' && error?.status !== 403) {
    const needsReauth = error?.code === 'SESSION_RECOVERY_REQUIRED';
    return (
      <div className="route-guard route-guard--error" role="alert">
        <div className="route-guard__card">
          <h2>{needsReauth ? 'Phiên đăng nhập cần xác thực lại' : 'Lỗi xác thực phiên làm việc'}</h2>
          <p>{error?.message || 'Không thể kiểm tra tài khoản hiện tại.'}</p>
          <div className="route-guard__actions">
            {!needsReauth && <Button onClick={retryBootstrap}>Thử lại</Button>}
            <Button emphasis="outline" onClick={logout}>
              {needsReauth ? 'Đăng nhập lại' : 'Đăng xuất'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (probeQuery.isPending) {
    return (
      <div className="route-guard route-guard--loading" role="status" aria-live="polite">
        <div className="route-guard__spinner" aria-hidden="true" />
        <p>Đang xác minh quyền quản trị viên…</p>
      </div>
    );
  }

  if (probeQuery.error) {
    const isDenied = probeQuery.error.status === 403 || probeQuery.error.status === 401;
    const needsReauth = probeQuery.error.code === 'SESSION_RECOVERY_REQUIRED';
    return (
      <div className="route-guard route-guard--error" role="alert">
        <div className="route-guard__card">
          <h2>
            {isDenied
              ? 'Không có quyền quản trị viên'
              : needsReauth
                ? 'Phiên đăng nhập cần xác thực lại'
                : 'Không thể kết nối API quản trị'}
          </h2>
          <AdminErrorAlert error={probeQuery.error} />
          <div className="route-guard__actions">
            {!isDenied && !needsReauth && <Button onClick={() => probeQuery.refetch()}>Thử lại</Button>}
            <Button emphasis="outline" onClick={logout}>Đăng xuất / Đổi tài khoản</Button>
            <Link className="admin-link-button admin-link-button--outline" to="/">Về trang chủ</Link>
          </div>
        </div>
      </div>
    );
  }

  const effectiveUser = user || { displayName: 'Quản trị viên', username: 'admin' };
  return <LiveWorkspaceShell user={effectiveUser} />;
}
