import { IconCreditCard } from "@tabler/icons-react";
import "./CheckoutPayment.css";

export default function CheckoutPayment({ methods, selectedId, onSelect, disabled }) {
  return <section className="checkout-payment" data-node-id="299:1968">
    <header className="checkout-payment__header" data-node-id="299:1969"><h2><IconCreditCard size={20} /> Phương thức thanh toán</h2></header>
    {methods.length === 0 && <p role="alert">Hiện chưa có phương thức thanh toán nào khả dụng.</p>}
    {methods.map((method) => (
      <label key={method.id} className="checkout-payment__option">
        <input
          type="radio"
          name="payment-method"
          checked={selectedId === method.id}
          onChange={() => onSelect(method.id)}
          disabled={disabled}
        />
        <span className="checkout-payment__radio" />
        <span>
          <strong>{method.name || method.code}</strong>
          <small>{method.code === "COD"
            ? "Thanh toán cho nhân viên giao hàng khi nhận đơn."
            : "Đơn hàng sẽ được xác nhận mà chưa thu tiền trực tuyến."}</small>
        </span>
      </label>
    ))}
  </section>;
}
