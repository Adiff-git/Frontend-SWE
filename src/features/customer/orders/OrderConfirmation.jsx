import { Link } from "react-router-dom";
import { formatVariantDescription } from "../products/productUtils.js";
import "../storefront/StorefrontPage.css";
import "./OrderConfirmation.css";

const money = (amount) => `${new Intl.NumberFormat("vi-VN").format(amount ?? 0)}₫`;

const SKIP_REASONS = {
  VARIANT_UNAVAILABLE: "phiên bản không còn bán",
  PRODUCT_UNAVAILABLE: "sản phẩm không còn khả dụng",
  PRODUCT_NOT_FOR_SALE: "sản phẩm ngừng bán",
  INVALID_QUANTITY: "số lượng không hợp lệ",
  INVALID_PRICE: "giá không hợp lệ",
  INVENTORY_UNAVAILABLE: "hết hàng",
  INSUFFICIENT_STOCK: "không đủ hàng trong kho",
};

export default function OrderConfirmation({ order, skippedItems }) {
  return <main className="storefront order-confirmation">
    <div className="order-confirmation__container">
      <header className="order-confirmation__header">
        <h1>Đặt hàng thành công!</h1>
        <p>Mã đơn hàng: <strong>{order.orderNumber}</strong></p>
        <p>Thanh toán khi nhận hàng (COD)</p>
      </header>

      {skippedItems.length > 0 && <p className="order-confirmation__warning" role="status">
        {skippedItems.length} sản phẩm chưa được đặt và vẫn còn trong giỏ hàng của bạn
        ({[...new Set(skippedItems.map((s) => SKIP_REASONS[s.reason] ?? "không đủ điều kiện"))].join(", ")}).
      </p>}

      <section className="order-confirmation__card">
        <h2>Giao đến</h2>
        <p><strong>{order.recipientNameSnapshot}</strong> · {order.recipientPhoneSnapshot}</p>
        <p>{order.deliveryAddressSnapshot}</p>
      </section>

      <section className="order-confirmation__card">
        <h2>Sản phẩm</h2>
        <ul className="order-confirmation__items">
          {order.items.map((item) => <li key={item.id}>
            {item.primaryImageUrl ? <img src={item.primaryImageUrl} alt="" /> : <div className="order-confirmation__thumb" />}
            <div>
              <strong>{item.productNameSnapshot}</strong>
              <span>{formatVariantDescription(item.variantOptionsSnapshot, item.variantSkuSnapshot)}</span>
              <small>SL {item.quantity}</small>
            </div>
            <b>{money(item.lineTotal.amount)}</b>
          </li>)}
        </ul>

        <dl className="order-confirmation__totals">
          <div><dt>Tiền hàng</dt><dd>{money(order.merchandiseTotal.amount)}</dd></div>
          {order.voucherDiscount.amount > 0 && <div>
            <dt>Voucher {order.voucher?.code}</dt><dd>-{money(order.voucherDiscount.amount)}</dd>
          </div>}
          <div className="order-confirmation__grand"><dt>Tổng thanh toán</dt><dd>{money(order.payableTotal.amount)}</dd></div>
        </dl>
      </section>

      <div className="order-confirmation__actions">
        <Link to={`/orders/${order.id}`}>Xem đơn hàng</Link>
        <Link to="/">Tiếp tục mua sắm</Link>
      </div>
    </div>
  </main>;
}
