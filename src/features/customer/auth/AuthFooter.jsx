import { Link } from 'react-router-dom';
import logo from '../../../assets/auth/logo.png';
import { toMailtoHref, toTelHref, useStoreInfo } from '../../../hooks/useStoreInfo';

function AuthFooter() {
  const { storeName, hotline, email, branches } = useStoreInfo();
  const hotlineHref = toTelHref(hotline);
  const emailHref = toMailtoHref(email);
  const branchNames = branches.map((branch) => branch.name?.trim()).filter(Boolean);

  return (
    <footer className="auth-layout__footer">
      <div className="auth-layout__footer-columns">
        <div className="auth-layout__brand">
          <Link className="auth-layout__logo" to="/" aria-label={`${storeName} — Trang chủ`}>
            <img src={logo} alt={storeName} />
          </Link>
          <p>Thiết bị công nghệ &amp; phần cứng cao cấp. Trải nghiệm mua sắm rõ ràng, tinh tế.</p>
        </div>
        <nav className="auth-layout__support" aria-label="Hỗ trợ khách hàng">
          <h2>Hỗ trợ khách hàng</h2>
          <span>Hướng dẫn mua hàng trực tuyến</span>
          <Link to="/profile/orders">Tra cứu &amp; theo dõi đơn hàng</Link>
          <Link to="/products">Tìm kiếm và lọc sản phẩm</Link>
        </nav>
        <div className="auth-layout__contact">
          <h2>Liên hệ {storeName}</h2>
          {hotline && hotlineHref && (
            <a className="auth-layout__hotline" href={hotlineHref}>{hotline}</a>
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
      <div className="auth-layout__copyright">
        <span>© {new Date().getFullYear()} {storeName}</span>
      </div>
    </footer>
  );
}

export default AuthFooter;
