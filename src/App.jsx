import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import CustomerLayout from './components/CustomerLayout';
import AuthLayout from './components/AuthLayout';
import SignupSessionCleanup from './features/customer/auth/SignupSessionCleanup';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import { BASE_URL } from './api/client';
import AdminBoundary from './components/AdminBoundary';
import LogoutConfirmationProvider from './features/customer/account/LogoutConfirmationProvider';
import AccountLayout from './features/customer/account/AccountLayout';
import RecentlyViewed from './features/customer/recently-viewed/RecentlyViewed';
import HomePage from './pages/Customer/HomePage';
import ProductListingPage from './pages/Customer/ProductListingPage';
import ProductPage from './pages/Customer/ProductPage';
import ComparisonPage from './pages/Customer/ComparisonPage';
import ProfileInfoPage from './pages/Customer/ProfileInfoPage';
import OrdersPage from './pages/Customer/OrdersPage';
import MyReviewsScreen from './features/customer/reviews/MyReviewsScreen';
import AddressesPage from './pages/Customer/AddressesPage';
import CartPage from './pages/Customer/CartPage';
import useCartCount from './features/customer/cart/useCartCount';
import PaymentReturnPage from './features/customer/checkout/PaymentReturnPage';
import PointsWallet from './features/customer/account/PointsWallet';
import CheckoutPage from './pages/Customer/CheckoutPage';
import ConfirmationPage from './pages/Customer/OrderConfirmationPage';
import NotFoundPage from './pages/Customer/NotFoundPage';
import LoginPage from './pages/Auth/LoginPage';
import SignupPage from './pages/Auth/SignupPage';
import SignupVerifyPage from './pages/Auth/SignupVerifyPage';
import ForgotPassPage from './pages/Auth/ForgotPassPage';
import ResetPassPage from './pages/Auth/ResetPassPage';
import GoogleCallbackPage from './pages/Auth/GoogleCallbackPage';

const useMockAdminWorkspace = import.meta.env.DEV && !BASE_URL;
const canMountLiveAdmin =
  Boolean(BASE_URL) ||
  String(import.meta.env.VITE_ENABLE_MOCK || '').toLowerCase() === 'false';
const AdminRouteTarget = useMockAdminWorkspace
  ? lazy(() => import('./features/admin/AdminWorkspace'))
  : canMountLiveAdmin
    ? lazy(() => import('./features/admin/live/LiveAdminWorkspace'))
    : null;

function App({ googleCallback }) {
  const cartCount = useCartCount();

  return (
    <LogoutConfirmationProvider>
      <SignupSessionCleanup />
      <Routes>
        <Route path="/auth/google/callback" element={<GoogleCallbackPage callback={googleCallback} />} />
        <Route path="/auth/google/error" element={<GoogleCallbackPage callback={googleCallback} />} />
        {/* Auth routes */}
        <Route element={<AuthLayout />}>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/signup/verify" element={<SignupVerifyPage />} />
            <Route path="/register" element={<Navigate to="/signup" replace />} />
            <Route path="/register/verify" element={<Navigate to="/signup/verify" replace />} />
          </Route>
          {/* Password reset request & link work regardless of stale/active browser session */}
          <Route path="/forgot-password" element={<ForgotPassPage />} />
          <Route path="/login/forget" element={<ForgotPassPage />} />
          <Route path="/set-initial-password" element={<ResetPassPage key="initial" initialPassword />} />
          <Route path="/reset-password" element={<ResetPassPage />} />
          <Route path="/login/reset" element={<ResetPassPage />} />
        </Route>

        {/* Customer Storefront layout */}
        <Route element={<CustomerLayout cartCount={cartCount} />}>
          {/* Public customer routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductListingPage />} />
          <Route path="/products/:id" element={<ProductPage />} />
          <Route path="/comparison" element={<ComparisonPage />} />

          {/* Protected customer routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/cart" element={<CartPage />} />
            <Route element={<AccountLayout />}>
              <Route path="/profile" element={<Navigate to="/profile/info" replace />} />
              <Route path="/profile/info" element={<ProfileInfoPage />} />
              <Route path="/profile/orders" element={<OrdersPage />} />
              <Route path="/profile/points" element={<PointsWallet />} />
              <Route path="/profile/recently-viewed" element={<RecentlyViewed />} />
              <Route path="/profile/reviews" element={<MyReviewsScreen />} />
              <Route path="/profile/addresses" element={<AddressesPage />} />
            </Route>
            <Route path="/checkout/return" element={<PaymentReturnPage />} />
            <Route path="/checkout/payment/return" element={<PaymentReturnPage />} />
            <Route path="/checkout/payments/:paymentId" element={<PaymentReturnPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/orders/:orderId/confirmation" element={<ConfirmationPage />} />
            <Route path="/orders/:orderId" element={<ConfirmationPage detail />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Admin workspace: live ROLE_ADMIN portal when API is configured, DEV-only mock preview otherwise */}
        <Route path="/admin/*" element={AdminRouteTarget ? <Suspense fallback={<p role="status">Đang mở không gian quản trị…</p>}><AdminRouteTarget /></Suspense> : <AdminBoundary />} />
      </Routes>
    </LogoutConfirmationProvider>
  );
}

export default App;
