import { IconArrowRight } from "@tabler/icons-react";
import "./CheckoutSummary.css";

const money = (price) => `${new Intl.NumberFormat("vi-VN").format(price)}₫`;

export default function CheckoutSummary({ items, subtotal, shippingFee, onConfirm }) {
  const total = subtotal + shippingFee;
  return <section className="checkout-summary" data-node-id="299:1981">
    <header className="checkout-summary__header" data-node-id="299:1982"><h2>Tóm tắt đơn hàng</h2><span>{items.length} món</span></header>
    <div className="checkout-summary__items" data-node-id="299:1986">{items.map((item, index) => <article className="checkout-summary__item" key={item.id} data-node-id={index === 0 ? "299:1987" : "299:1995"}>
      <img src={item.image} alt="" />
      <div><strong>{item.name}</strong><span>{item.variant} · {item.sku}</span><small>SL {item.quantity}</small></div>
      <b>{money(item.price * item.quantity)}</b>
    </article>)}</div>
    <div className="checkout-summary__ledger"><div><span>Tiền hàng ({items.length} sản phẩm)</span><strong>{money(subtotal)}</strong></div><div><span>Phí vận chuyển tiêu chuẩn</span><strong className="checkout-summary__free">{shippingFee ? money(shippingFee) : "0₫"}</strong></div></div>
    <div className="checkout-summary__total"><strong>TỔNG THANH TOÁN:</strong><b>{money(total)}</b><span>Đã bao gồm VAT</span></div>
    <button className="checkout-summary__confirm" type="button" onClick={onConfirm}>XÁC NHẬN ĐẶT HÀNG ({money(total)}) <IconArrowRight size={16} /></button>
    <div className="checkout-summary__back"><span aria-hidden="true">←</span> Quay lại giỏ hàng</div>
  </section>;
}
