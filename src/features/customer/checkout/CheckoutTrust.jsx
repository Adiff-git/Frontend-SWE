import { IconPhone, IconTruck } from "@tabler/icons-react";
import "./CheckoutTrust.css";

export default function CheckoutTrust() {
  return <section className="checkout-trust" data-node-id="299:2024">
    <div className="checkout-trust__delivery"><span className="checkout-trust__icon"><IconTruck size={17} /></span><div><strong>Giao tận nơi</strong><span>Kiểm tra hàng trước khi thanh toán</span></div></div>
    <div className="checkout-trust__contact"><IconPhone size={14} /><span>Hỗ trợ: 08:30 – 21:30</span><strong>1800 6868</strong></div>
    <p>Dự kiến nhận: 30/10 – 01/11/2026</p>
  </section>;
}
