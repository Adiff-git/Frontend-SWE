import { Link } from "react-router-dom";
import { IconPlus, IconTruck } from "@tabler/icons-react";
import "./CheckoutDelivery.css";

export default function CheckoutDelivery({
  addresses = [],
  addressId,
  onSelectAddress,
  note = "",
  onNoteChange,
  onAddAddress,
}) {
  return <section className="checkout-delivery" data-node-id="299:1938">
    <header className="checkout-delivery__header" data-node-id="299:1939">
      <h2><IconTruck size={20} /> Giao tận nơi</h2>
      <span>Địa chỉ giao hàng</span>
    </header>

    {addresses.length > 0 ? (
      <div className="checkout-delivery__address" data-node-id="299:1945">
        <div className="checkout-delivery__list">
          {addresses.map((a) => (
            <label
              className={`checkout-delivery__choice${a.id === addressId ? " checkout-delivery__choice--selected" : ""}`}
              key={a.id}
            >
              <input
                type="radio"
                name="delivery-address"
                checked={a.id === addressId}
                onChange={() => onSelectAddress(a.id)}
              />
              <span className="checkout-delivery__radio" />
              <span className="checkout-delivery__address-content">
                <span className="checkout-delivery__topline">
                  <strong>{a.recipientName}</strong>
                  <span>· {a.recipientPhone}</span>
                  {a.isDefault && <span className="checkout-delivery__default">MẶC ĐỊNH</span>}
                </span>
                <span className="checkout-delivery__address-text">{a.addressText}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="checkout-delivery__note">
          <label htmlFor="delivery-note">Ghi chú giao hàng (Tuỳ chọn)</label>
          <textarea
            id="delivery-note"
            value={note}
            onChange={(e) => onNoteChange?.(e.target.value)}
            maxLength={500}
            placeholder="Ví dụ: Gọi trước khi giao 15 phút, gửi lễ tân toà nhà..."
            rows="1"
          />
        </div>
      </div>
    ) : (
      <div className="checkout-delivery__empty" role="status">
        <p>Bạn chưa có địa chỉ giao hàng nào. Vui lòng thêm địa chỉ để tiếp tục đặt hàng.</p>
        <Link to="/profile/addresses">Quản lý địa chỉ</Link>
      </div>
    )}

    <button className="checkout-delivery__add" type="button" onClick={onAddAddress}>
      <IconPlus size={16} /> Thêm địa chỉ
    </button>
  </section>;
}