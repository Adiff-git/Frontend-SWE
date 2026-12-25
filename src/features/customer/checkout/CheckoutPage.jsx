import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AddressFormDialog from "../account/AddressFormDialog.jsx";
import CheckoutDelivery from "./CheckoutDelivery.jsx";
import CheckoutPayment from "./CheckoutPayment.jsx";
import CheckoutSummary from "./CheckoutSummary.jsx";
import CheckoutTrust from "./CheckoutTrust.jsx";
import VoucherPicker from "./VoucherPicker.jsx";
import useCheckout from "./useCheckout.js";
import { paymentLink } from "./paymentLink.js";
import "../storefront/StorefrontPage.css";
import Breadcrumb from "../../../components/Breadcrumb.jsx";
import { useQueryClient } from "@tanstack/react-query";
import useAuth from "../../../hooks/useAuth";
import { cartQueryKey } from "../cart/cartQueries.js";
import "./CheckoutPage.css";

export default function CheckoutPage() {
  const navigate = useNavigate();
  const checkout = useCheckout();
  const queryClient = useQueryClient();
  const { user, generation } = useAuth();
  const [addressDialogOpen, setAddressDialogOpen] = useState(false);
  const [addressPending, setAddressPending] = useState(false);

  async function handleCreateAddress(payload) {
    setAddressPending(true);
    try {
      await checkout.addAddress(payload); // must throw on failure so the form shows the error
    } finally {
      setAddressPending(false);
    }
  }

  async function handleConfirm() {
    const receipt = await checkout.submit(); // undefined on failure
    if (receipt && user?.id) {
      queryClient.invalidateQueries({ queryKey: cartQueryKey(user.id, generation) });
    }
    if (receipt?.paymentId) {
      // Leave a resumable status page in browser history before going off-site.
      navigate(`/checkout/payments/${receipt.paymentId}`, { replace: true });
      const url = paymentLink(receipt);
      if (url) window.location.assign(url);
    } else if (receipt?.order) {
      // skippedItems only exists on this receipt, so pass it along in router state
      navigate(`/orders/${receipt.order.id}/confirmation`, { state: { receipt }, replace: true });
    }
  }

  if (checkout.loading) {
    return <main className="storefront checkout-page"><p role="status">Đang tải...</p></main>;
  }

  if (!checkout.cart && checkout.error) {
    return <main className="storefront checkout-page">
      <p role="alert">Không thể tải thông tin thanh toán. {checkout.error.message}</p>
      <button type="button" onClick={checkout.reload}>Thử lại</button>
    </main>;
  }

  if (checkout.items.length === 0) {
    return <main className="storefront checkout-page">
      <p>Không có sản phẩm nào được chọn để thanh toán.</p>
      <Link to="/cart">Quay lại giỏ hàng</Link>
    </main>;
  }

  return <main className="storefront checkout-page" data-node-id="299:1930">
    <div className="checkout-page__container" data-node-id="299:1931">
      <Breadcrumb
        className="checkout-page__breadcrumb"
        data-node-id="299:1932"
        items={[
          { label: "Giỏ hàng", to: "/cart" },
          { label: "Thanh toán" },
        ]}
      />
      <div className="checkout-page__layout" data-node-id="299:1936">
        <div className="checkout-page__form">
          <CheckoutDelivery
              addresses={checkout.addresses}
              addressId={checkout.addressId}
              onSelectAddress={checkout.setAddressId}
              note={checkout.note}
              onNoteChange={checkout.setNote}  
              onAddAddress={() => setAddressDialogOpen(true)}
          />
          <CheckoutPayment
            checkout={checkout}
            methods={checkout.paymentMethods}
            selectedId={checkout.paymentMethodId}
            onSelect={checkout.setPaymentMethodId}
            disabled={checkout.submitting}
          />
        </div>
        <div className="checkout-page__aside">
          <CheckoutSummary
            items={checkout.items}
            subtotal={checkout.subtotal}
            voucherDiscount={checkout.voucherDiscount}
            shippingFee={checkout.shippingFee}
            total={checkout.total}
            points={checkout.validPoints ? Number(checkout.points) : 0}
            invalidAmount={checkout.invalidAmount}
            missingReason={
              checkout.submitting || checkout.voucherBusy
                ? ""
                : checkout.addressId == null
                  ? "Vui lòng thêm hoặc chọn địa chỉ giao hàng để đặt hàng."
                  : checkout.paymentMethodId == null
                    ? "Vui lòng chọn phương thức thanh toán để đặt hàng."
                    : !checkout.validPoints
                      ? "Số điểm sử dụng không hợp lệ."
                      : ""
            }
            submitting={checkout.submitting}
            disabled={!checkout.canSubmit}
            onConfirm={handleConfirm}
          >
            <VoucherPicker
              vouchers={checkout.vouchers}
              selected={checkout.voucher}
              clearedReason={checkout.cart?.voucherSelectionClearedReason ?? null}
              busy={checkout.voucherBusy || checkout.submitting}
              onApplyCode={checkout.applyCode}
              onSelect={checkout.selectVoucher}
              subtotal={checkout.subtotal}
            />
          </CheckoutSummary>
          <CheckoutTrust />
        </div>
      </div>
      {checkout.error && <p className="checkout-page__notice" role="alert">{checkout.error.message}</p>}
    </div>
    <AddressFormDialog
      open={addressDialogOpen}
      onClose={() => setAddressDialogOpen(false)}
      onSubmit={handleCreateAddress}
      isPending={addressPending}
    />
  </main>;
}
