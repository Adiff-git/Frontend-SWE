import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listPaymentMethods } from "../checkout/checkoutApi.js";
import OrderAftercare from "./OrderAftercare";
import { money, orderDate, statusLabels } from "./orderDisplay.js";
import { Link } from "react-router-dom";
import { formatVariantDescription } from "../products/productUtils.js";
import "../storefront/StorefrontPage.css";
import "./OrderConfirmation.css";
import ReviewDialog from "../reviews/ReviewDialog";
import useMyReviews from "../reviews/useMyReviews";
import { orderReviewCounts } from "../reviews/reviewsApi";

const SKIP_REASONS = {
  VARIANT_UNAVAILABLE: "phiên bản không còn bán",
  PRODUCT_UNAVAILABLE: "sản phẩm không còn khả dụng",
  PRODUCT_NOT_FOR_SALE: "sản phẩm ngừng bán",
  INVALID_QUANTITY: "số lượng không hợp lệ",
  INVALID_PRICE: "giá không hợp lệ",
  INVENTORY_UNAVAILABLE: "hết hàng",
  INSUFFICIENT_STOCK: "không đủ hàng trong kho",
};

export default function OrderConfirmation({ order, skippedItems, detail }) {
  const pendingPreview = import.meta.env.DEV && order.status === "PENDING";
  const canReview = detail && (order.status === "COMPLETED" || pendingPreview);
  const history = useMyReviews(canReview);
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  const counts = canReview && history.data && orderReviewCounts(order, history.data);

  function reviewControl(item) {
    if (!canReview || !item.productId || !history.data || history.isError) return null;
    const { reviewed, total } = counts.get(item.id);
    if (reviewed >= total) return <Link className="review-order-link" to="/profile/reviews">✓ Đã đánh giá</Link>;
    return <>
      {reviewed > 0 && <small>Đã đánh giá {reviewed}/{total} sản phẩm cùng phiên bản</small>}
      <button className="review-order-link" disabled={history.isFetching}
        onClick={() => { setSaved(false); setSelected(item); }}>Đánh giá</button>
    </>;
  }
  const { data: methods } = useQuery({
    queryKey: ["orders", "paymentMethods"],
    queryFn: listPaymentMethods,
    enabled: order.paymentMethodId != null,
    retry: false,
  });
  const method = methods?.find((entry) => entry.id === order.paymentMethodId);

  return <main className="storefront order-confirmation">
    <div className="order-confirmation__container">
      <header className="order-confirmation__header">
        <h1>{detail ? "Chi tiết đơn hàng" : "Đặt hàng thành công!"}</h1>
        <p>Mã đơn hàng: <strong>{order.orderNumber}</strong></p>
        <p>Đặt ngày {orderDate(order.placedAt)} · {statusLabels[order.status]}</p>
        {order.cancellationReason && <p>Lý do hủy: {order.cancellationReason}</p>}
        {(method || order.payment) && <p>{method?.name ?? order.payment.method}</p>}
      </header>

      {skippedItems.length > 0 && <p className="order-confirmation__warning" role="status">
        {skippedItems.length} sản phẩm chưa được đặt và vẫn còn trong giỏ hàng của bạn
        ({[...new Set(skippedItems.map((s) => SKIP_REASONS[s.reason] ?? "không đủ điều kiện"))].join(", ")}).
      </p>}

      <section className="order-confirmation__card">
        <h2>Giao đến</h2>
        <p><strong>{order.recipientNameSnapshot}</strong> · {order.recipientPhoneSnapshot}</p>
        <p>{order.deliveryAddressSnapshot}</p>
        {order.note && <p>Ghi chú: {order.note}</p>}
      </section>

      <section className="order-confirmation__card">
        <h2>Sản phẩm</h2>
        {canReview && history.isPending && <p role="status">Đang kiểm tra đánh giá…</p>}
        {canReview && history.isError && <p role="alert">Không thể tải đánh giá. <button onClick={() => history.refetch()}>Thử lại</button></p>}
        {saved && <p role="status">Đã gửi đánh giá.</p>}
        {canReview && selected && <ReviewDialog action="create" orderId={order.id} item={selected} pendingPreview={pendingPreview}
          onClose={() => setSelected(null)} onSaved={() => { setSelected(null); setSaved(true); }} />}
        <ul className="order-confirmation__items">
          {order.items.map((item) => <li key={item.id}>
            {item.primaryImageUrl ? <img src={item.primaryImageUrl} alt="" /> : <div className="order-confirmation__thumb" />}
            <div>
              <strong>{item.productNameSnapshot}</strong>
              <span>{formatVariantDescription(item.variantOptionsSnapshot, item.variantSkuSnapshot)}</span>
              <small>SL {item.quantity}</small>
              {reviewControl(item)}
            </div>
            <b>{money(item.lineTotal.amount)}</b>
          </li>)}
        </ul>

        <dl className="order-confirmation__totals">
          <div><dt>Tiền hàng</dt><dd>{money(order.merchandiseTotal.amount)}</dd></div>
          {order.shippingFee && <div><dt>Phí vận chuyển</dt><dd>{money(order.shippingFee.amount)}</dd></div>}
          {order.voucherDiscount.amount > 0 && <div>
            <dt>Voucher {order.voucher?.code}</dt><dd>-{money(order.voucherDiscount.amount)}</dd>
          </div>}
          <div className="order-confirmation__grand"><dt>Tổng thanh toán</dt><dd>{money(order.payableTotal.amount)}</dd></div>
          {order.payment && <>
            {order.payment.pointsUsedVnd > 0 && <div><dt>Điểm đã dùng</dt><dd>{money(order.payment.pointsUsedVnd)}</dd></div>}
            <div><dt>{({ PAID: "Đã thanh toán", UNPAID: "Chưa thanh toán", VOID: "Đã hủy", REFUNDED: "Đã hoàn vào ví điểm" })[order.payment.status]} ({order.payment.method})</dt>
              <dd>{money(order.payment.amountVnd)}</dd></div>
          </>}
        </dl>
      </section>

      {detail && <OrderAftercare order={order} method={method} />}
      <div className="order-confirmation__actions">
        {detail ? <Link to="/profile/orders">Đơn hàng của tôi</Link>
          : <Link to={`/orders/${order.id}`}>Xem đơn hàng</Link>}
        <Link to="/">Tiếp tục mua sắm</Link>
      </div>
    </div>
  </main>;
}
