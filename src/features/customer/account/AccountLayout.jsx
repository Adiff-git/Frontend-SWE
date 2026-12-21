import { Outlet, useLocation } from 'react-router-dom';
import AccountSidebar from './AccountSidebar';
import StoreFooter from '../../../components/StoreFooter';
import Breadcrumb from '../../../components/Breadcrumb';
import './AccountLayout.css';

const BREADCRUMB_MAP = {
  '/profile': 'Hồ sơ của tôi',
  '/profile/info': 'Hồ sơ của tôi',
  '/profile/orders': 'Đơn hàng của tôi',
  '/profile/points': 'Ví điểm',
  '/profile/recently-viewed': 'Sản phẩm đã xem',
  '/profile/reviews': 'Đánh giá của tôi',
  '/profile/addresses': 'Sổ địa chỉ nhận hàng',
};

export default function AccountLayout() {
  const location = useLocation();
  const currentSection = BREADCRUMB_MAP[location.pathname] || 'Tài khoản';

  return (
    <div className="account-layout">
      <div className="account-layout__container">
        <Breadcrumb
          items={[
            { label: 'Tài khoản', to: '/profile/info' },
            { label: currentSection },
          ]}
        />

        {/* Content columns */}
        <div className="account-layout__content">
          <AccountSidebar />
          <section className="account-layout__main">
            <Outlet />
          </section>
        </div>
      </div>

      <StoreFooter />
    </div>
  );
}

