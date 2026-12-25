import logo from '../../../assets/auth/logo.png';
import "./StorefrontFooter.css";

export default function StorefrontFooter() {
  return (
    <footer className="storefront-footer" data-node-id="212:46">
      <div className="storefront-footer__inner">
        <div className="storefront-footer__brand">
          <img src={logo} alt="Chạm Tech" />
          <p>Thiết bị công nghệ &amp; phần cứng cao cấp. Trải nghiệm mua sắm rõ ràng, tinh tế.</p>
        </div>
        <div className="storefront-footer__column">
          <h2>Hỗ trợ khách hàng</h2>
          <a href="/profile/orders">Tra cứu &amp; theo dõi đơn hàng</a>
          <a href="#featured-products">Tìm kiếm và lọc sản phẩm</a>
        </div>
        <div className="storefront-footer__copyright">© {new Date().getFullYear()} Chạm Tech</div>
      </div>
    </footer>
  );
}
