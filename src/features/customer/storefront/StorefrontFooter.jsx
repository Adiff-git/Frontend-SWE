import { Link } from 'react-router-dom';
import logo from '../../../assets/auth/logo.png';
import { toMailtoHref, toTelHref, useStoreInfo } from '../../../hooks/useStoreInfo';
import './StorefrontFooter.css';

export default function StorefrontFooter() {
  const { storeName, hotline, email, branches } = useStoreInfo();
  const hotlineHref = toTelHref(hotline);
  const emailHref = toMailtoHref(email);

  return (
    <footer className="storefront-footer" data-node-id="212:46">
      <div className="storefront-footer__inner">
        <div className="storefront-footer__brand">
          <Link className="storefront-footer__logo" to="/" aria-label={`${storeName} — Trang chủ`}>
            <img src={logo} alt={storeName} />
          </Link>
          <p>Thiết bị công nghệ &amp; phần cứng cao cấp. Trải nghiệm mua sắm rõ ràng, tinh tế.</p>
        </div>
        <div className="storefront-footer__column">
          <h2>Hỗ trợ khách hàng</h2>
          <a href="/profile/orders">Tra cứu &amp; theo dõi đơn hàng</a>
          <a href="#featured-products">Tìm kiếm và lọc sản phẩm</a>
        </div>
        <div className="storefront-footer__column">
          <h2>Liên hệ {storeName}</h2>
          {hotline && hotlineHref && (
            <a className="storefront-footer__hotline" href={hotlineHref}>{hotline}</a>
          )}
          {email && emailHref && (
            <a href={emailHref}>{email}</a>
          )}
          <span className="storefront-footer__note">Hỗ trợ thông tin sản phẩm và đơn hàng</span>
        </div>
        {branches.length > 0 && (
          <div className="storefront-footer__branches">
            <h2>Hệ thống cửa hàng</h2>
            <ul className="storefront-footer__branch-list">
              {branches.map((branch, index) => {
                const branchPhoneHref = toTelHref(branch.phone);
                return (
                  <li key={`${branch.name || 'branch'}-${index}`} className="storefront-footer__branch">
                    {branch.name && <strong>{branch.name}</strong>}
                    {branch.address && <span>{branch.address}</span>}
                    {branch.phone && branchPhoneHref && (
                      <a href={branchPhoneHref}>{branch.phone}</a>
                    )}
                    {branch.openingHours && <span>{branch.openingHours}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="storefront-footer__copyright">© {new Date().getFullYear()} {storeName}</div>
      </div>
    </footer>
  );
}
