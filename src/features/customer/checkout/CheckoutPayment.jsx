import { IconCreditCard } from "@tabler/icons-react";
import "./CheckoutPayment.css";

export default function CheckoutPayment({ methods, selectedId, onSelect, disabled, checkout }) {
  const { points, setPoints, balance, maxPoints, validPoints } = checkout;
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
            : method.code === "VNPAY" ? "Bạn sẽ được chuyển đến VNPAY để thanh toán." : null}</small>
        </span>
      </label>
    ))}
    {balance == null && <p>Không thể tải số dư điểm. Bạn vẫn có thể thanh toán không dùng điểm.</p>}
    {balance > 0 && <div className="checkout-points">
      <label htmlFor="points">Dùng điểm tích lũy (có {balance.toLocaleString("vi-VN")} điểm)</label>
      <input id="points" inputMode="numeric" placeholder="0" value={points}
        disabled={disabled} aria-invalid={!validPoints}
        onChange={(event) => {
          if (/^\d*$/.test(event.target.value)) setPoints(event.target.value);
        }} />
      <small>1 điểm = 1₫</small>
      {!validPoints && <p role="alert">Chỉ có thể dùng tối đa {maxPoints.toLocaleString("vi-VN")} điểm.</p>}
    </div>}
  </section>;
}
