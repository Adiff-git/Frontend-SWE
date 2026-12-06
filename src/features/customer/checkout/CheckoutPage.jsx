import { useState } from "react";
import { checkoutItems, savedAddress, shippingFee } from "../../../mocks/checkout.js";
import CheckoutDelivery from "./CheckoutDelivery.jsx";
import CheckoutPayment from "./CheckoutPayment.jsx";
import CheckoutSummary from "./CheckoutSummary.jsx";
import CheckoutTrust from "./CheckoutTrust.jsx";
import "../storefront/StorefrontPage.css";
import "./CheckoutPage.css";

export default function CheckoutPage() {
  const [deliveryNote, setDeliveryNote] = useState("");
  const [notice, setNotice] = useState("");
  const subtotal = checkoutItems.reduce((total, item) => total + item.price * item.quantity, 0);

  return <main className="storefront checkout-page" data-node-id="299:1930">
    <div className="checkout-page__container" data-node-id="299:1931">
      <div className="checkout-page__breadcrumb" data-node-id="299:1932"><span>Giỏ hàng</span><span>/</span><strong>Thanh toán COD</strong></div>
      <div className="checkout-page__layout" data-node-id="299:1936">
        <div className="checkout-page__form">
          <CheckoutDelivery address={savedAddress} note={deliveryNote} onNoteChange={setDeliveryNote} onAddAddress={() => setNotice("Thêm địa chỉ sẽ khả dụng sau khi tích hợp tài khoản.")} />
          <CheckoutPayment />
        </div>
        <div className="checkout-page__aside">
          <CheckoutSummary items={checkoutItems} subtotal={subtotal} shippingFee={shippingFee} onConfirm={() => setNotice("Đây là bản xem trước, đơn hàng chưa được gửi.")} />
          <CheckoutTrust />
        </div>
      </div>
      {notice && <p className="checkout-page__notice" role="status">{notice}</p>}
    </div>
  </main>;
}
