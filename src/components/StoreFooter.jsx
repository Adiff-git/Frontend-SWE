import { Link } from 'react-router-dom';
import logo from '../assets/auth/logo.png';
import { toMailtoHref, toTelHref, useStoreInfo } from '../hooks/useStoreInfo';
import './StoreFooter.css';

export default function StoreFooter() {
  const { storeName, hotline, email, branches } = useStoreInfo();
  const hotlineHref = toTelHref(hotline);
  const emailHref = toMailtoHref(email);
  const branchNames = branches.map((branch) => branch.name?.trim()).filter(Boolean);

  return (
    <footer className="store-footer" role="contentinfo">
      <div className="store-footer__columns">
        <div className="store-footer__brand">
          <Link className="store-footer__logo" to="/" aria-label={`${storeName} — Trang chủ`}>
            <img src={logo} alt={storeName} />
          </Link>
          <p>Thiết bị công nghệ &amp; phần cứng cao cấp. Trải nghiệm mua sắm rõ ràng, tinh tế.</p>
        </div>
        <nav className="store-footer__col" aria-label="Hỗ trợ khách hàng">
          <h3>Hỗ trợ khách hàng</h3>
          <Link to="/">Hướng dẫn mua hàng trực tuyến</Link>
          <Link to="/profile/orders">Tra cứu &amp; theo dõi đơn hàng</Link>
          <Link to="/products">Tìm kiếm và lọc sản phẩm</Link>
        </nav>
        <div className="store-footer__col">
          <h3>Liên hệ {storeName}</h3>
          {hotline && hotlineHref && (
            <a className="store-footer__phone" href={hotlineHref}>{hotline}</a>
          )}
          {email && emailHref && (
            <a href={emailHref}>{email}</a>
          )}
          <p>Hỗ trợ thông tin sản phẩm và đơn hàng</p>
          {branches.length > 0 && (
            <p>
              {branchNames.length > 0
                ? `${branchNames.length} chi nhánh: ${branchNames.join(', ')}`
                : `${branches.length} chi nhánh`}
            </p>
          )}
        </div>
      </div>
      <div className="store-footer__divider" />
      <div className="store-footer__bottom">
        <span>© {new Date().getFullYear()} {storeName}</span>
      </div>
    </footer>
  );
}
