import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { formatVariantDescription } from "../products/productUtils.js";
import "./CheckoutSummary.css";

const money = (price) => `${new Intl.NumberFormat("vi-VN").format(price ?? 0)}₫`;

export default function CheckoutSummary({
  items,
  subtotal,
  voucherDiscount = 0,
  shippingFee,
  total,
  points = 0,
  invalidAmount,
  missingReason = "",
  submitting = false,
  disabled = false,
  onConfirm,
  children,
}) {
  return <section className="checkout-summary" data-node-id="299:1981">
    <header className="checkout-summary__header" data-node-id="299:1982"><h2>Tóm tắt đơn hàng</h2><span>{items.length} món</span></header>
    <div className="checkout-summary__items" data-node-id="299:1986">{items.map((item, index) => <article className="checkout-summary__item" key={item.id} data-node-id={index === 0 ? "299:1987" : "299:1995"}>
      {item.primaryImageUrl ? <img src={item.primaryImageUrl} alt="" /> : <div className="checkout-summary__thumb-placeholder" />}
      <div>
      <strong className="checkout-summary__name" title={item.productName}>{item.productName}</strong>
      <span>{formatVariantDescription(item.options, item.sku)}</span><small>SL {item.quantity}</small></div>
      <b>{money(item.subtotal?.amount)}</b>
    </article>)}</div>
    {children}
    <div className="checkout-summary__ledger">
      <div><span>Tiền hàng ({items.length} sản phẩm)</span><strong>{money(subtotal)}</strong></div>
      {voucherDiscount > 0 && <div><span>Voucher</span><strong className="checkout-summary__free">-{money(voucherDiscount)}</strong></div>}
      <div><span>Phí vận chuyển</span><strong>{money(shippingFee)}</strong></div>
      {points > 0 && <div><span>Điểm tích lũy</span><strong className="checkout-summary__free">-{money(points)}</strong></div>}
    </div>
    <div className="checkout-summary__total"><strong>TỔNG THANH TOÁN:</strong><b>{money(total)}</b><span>Đã bao gồm VAT</span></div>
    {invalidAmount && <p className="checkout-summary__missing" role="alert">Số tiền qua VNPAY phải từ 5.000₫ đến 50.000.000₫.</p>}
    {!invalidAmount && missingReason && <p className="checkout-summary__missing" role="alert">{missingReason}</p>}
    <button className="checkout-summary__confirm" type="button" onClick={onConfirm} disabled={disabled}>
      {submitting ? "Đang xử lý..." : <>Đặt hàng <IconArrowRight size={16} /></>}
    </button>
    <Link className="checkout-summary__back" to="/cart"><span aria-hidden="true">←</span> Quay lại giỏ hàng</Link>
  </section>;
}
