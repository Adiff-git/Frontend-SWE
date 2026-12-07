import { IconCreditCard } from "@tabler/icons-react";
import "./CheckoutPayment.css";

export default function CheckoutPayment() {
  return <section className="checkout-payment" data-node-id="299:1968">
    <header className="checkout-payment__header" data-node-id="299:1969"><h2><IconCreditCard size={20} /> Phương thức thanh toán</h2></header>
    <label className="checkout-payment__option" data-node-id="299:1974"><input type="radio" name="payment-method" defaultChecked /><span className="checkout-payment__radio" /><span><strong>Thanh toán khi nhận hàng (COD)</strong><small>Thanh toán cho nhân viên giao hàng khi nhận đơn.</small></span></label>
  </section>;
}
