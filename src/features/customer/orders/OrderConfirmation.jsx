import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconCircleX,
  IconClock,
  IconMapPin,
  IconPackage,
  IconReceipt,
  IconTruck,
} from "@tabler/icons-react";
import Breadcrumb from "../../../components/Breadcrumb.jsx";
import { listPaymentMethods } from "../checkout/checkoutApi.js";
import OrderAftercare, { CancelOrder } from "./OrderAftercare";
import { getCancelOrderEligibility, money, orderDate, statusLabels } from "./orderDisplay.js";
import { formatVariantDescription } from "../products/productUtils.js";
import ReviewDialog from "../reviews/ReviewDialog";
import useMyReviews from "../reviews/useMyReviews";
import { orderReviewCounts } from "../reviews/reviewsApi";
import "../storefront/StorefrontPage.css";
import "./OrderConfirmation.css";

const SKIP_REASONS = {
  VARIANT_UNAVAILABLE: "phiên bản không còn bán",
  PRODUCT_UNAVAILABLE: "sản phẩm không còn khả dụng",
  PRODUCT_NOT_FOR_SALE: "sản phẩm ngừng bán",
  INVALID_QUANTITY: "số lượng không hợp lệ",
  INVALID_PRICE: "giá không hợp lệ",
  INVENTORY_UNAVAILABLE: "hết hàng",
  INSUFFICIENT_STOCK: "không đủ hàng trong kho",
};

const PROGRESS_STEPS = [
  { key: "PENDING", label: "Chờ xác nhận" },
  { key: "CONFIRMED", label: "Đã xác nhận" },
  { key: "SHIPPING", label: "Đang giao" },
  { key: "COMPLETED", label: "Hoàn thành" },
];

const PAYMENT_STATUS_LABELS = {
  PAID: "Đã thanh toán",
  UNPAID: "Chưa thanh toán",
  VOID: "Đã hủy",
  REFUNDED: "Đã hoàn vào ví điểm",
};

const STATUS_META = {
  PENDING: { tone: "pending", Icon: IconClock },
  CONFIRMED: { tone: "brand", Icon: IconCircleCheck },
  SHIPPING: { tone: "brand", Icon: IconTruck },
  COMPLETED: { tone: "success", Icon: IconCircleCheck },
  CANCELLED: { tone: "danger", Icon: IconCircleX },
  FAILED: { tone: "danger", Icon: IconAlertTriangle },
};

export default function OrderConfirmation({ order, skippedItems, detail }) {
  const canReview = detail && order.status === "COMPLETED";
  const history = useMyReviews(canReview);
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  const counts = canReview && history.data && orderReviewCounts(order, history.data);

  function reviewControl(item) {
    if (!canReview || !item.productId || !history.data || history.isError) return null;
    const { reviewed, total } = counts.get(item.id);
    if (reviewed >= total) return <Link className="order-item__review order-item__review--done" to="/profile/reviews">✓ Đã đánh giá</Link>;
    return (
      <div className="order-item__review-wrap">
        {reviewed > 0 && <small>Đã đánh giá {reviewed}/{total} sản phẩm cùng phiên bản</small>}
        <button
          type="button"
          className="order-item__review"
          disabled={history.isFetching}
          onClick={() => { setSaved(false); setSelected(item); }}
        >
          Đánh giá sản phẩm
        </button>
      </div>
    );
  }

  const { data: methods } = useQuery({
    queryKey: ["orders", "paymentMethods"],
    queryFn: listPaymentMethods,
    enabled: order.paymentMethodId != null,
    retry: false,
  });
  const method = methods?.find((entry) => entry.id === order.paymentMethodId);
  const statusMeta = STATUS_META[order.status] ?? { tone: "neutral", Icon: IconClock };
  const StatusIcon = statusMeta.Icon;
  const activeStepIndex = PROGRESS_STEPS.findIndex((step) => step.key === order.status);
  const showStepper = activeStepIndex >= 0;
  const paymentMethodLabel = method?.name ?? order.payment?.method ?? "";
  const cancelMeta = detail ? getCancelOrderEligibility(order, method) : null;

  return (
    <main className="storefront order-detail">
      <div className="order-detail__container">
        <Breadcrumb
          className="order-detail__breadcrumb"
          items={
            detail
              ? [
                  { label: "Đơn hàng của tôi", to: "/profile/orders" },
                  { label: order.orderNumber },
                ]
              : [
                  { label: "Giỏ hàng", to: "/cart" },
                  { label: "Xác nhận đơn hàng" },
                ]
          }
        />

        <header className="order-detail__hero">
          <div className="order-detail__hero-main">
            <span className={`order-detail__hero-icon order-detail__hero-icon--${statusMeta.tone}`} aria-hidden="true">
              <StatusIcon size={26} />
            </span>
            <div className="order-detail__hero-copy">
              <div className="order-detail__title-row">
                <h1>{detail ? "Chi tiết đơn hàng" : "Đặt hàng thành công!"}</h1>
                <span className={`order-badge order-badge--${statusMeta.tone}`}>
                  {statusLabels[order.status] ?? order.status}
                </span>
              </div>
              <p className="order-detail__meta">
                <span>Mã đơn: <strong className="order-detail__code">{order.orderNumber}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Đặt ngày {orderDate(order.placedAt)}</span>
                {paymentMethodLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{paymentMethodLabel}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {showStepper && (
            <ol className="order-stepper" aria-label="Tiến trình đơn hàng">
              {PROGRESS_STEPS.map((step, index) => {
                const state = index < activeStepIndex ? "done" : index === activeStepIndex ? "current" : "upcoming";
                return (
                  <li key={step.key} className={`order-stepper__step order-stepper__step--${state}`} aria-current={state === "current" ? "step" : undefined}>
                    <span className="order-stepper__dot">{index < activeStepIndex ? "✓" : index + 1}</span>
                    <span className="order-stepper__label">{step.label}</span>
                  </li>
                );
              })}
            </ol>
          )}

          {order.cancellationReason && (
            <p className="order-detail__alert order-detail__alert--danger" role="status">
              <strong>Lý do hủy:</strong> {order.cancellationReason}
            </p>
          )}
        </header>

        {skippedItems.length > 0 && (
          <p className="order-detail__alert order-detail__alert--warning" role="status">
            {skippedItems.length} sản phẩm chưa được đặt và vẫn còn trong giỏ hàng của bạn (
            {[...new Set(skippedItems.map((s) => SKIP_REASONS[s.reason] ?? "không đủ điều kiện"))].join(", ")}).
          </p>
        )}

        <div className="order-detail__grid">
          <div className="order-detail__main">
            <section className="order-card">
              <div className="order-card__head">
                <h2><IconPackage size={18} /> Sản phẩm</h2>
                <span className="order-card__count">{order.items.length} mặt hàng</span>
              </div>

              {canReview && history.isPending && <p className="order-detail__note" role="status">Đang kiểm tra đánh giá…</p>}
              {canReview && history.isError && (
                <p className="order-detail__alert order-detail__alert--danger" role="alert">
                  Không thể tải đánh giá. <button type="button" onClick={() => history.refetch()}>Thử lại</button>
                </p>
              )}
              {saved && <p className="order-detail__alert order-detail__alert--success" role="status">Đã gửi đánh giá thành công.</p>}
              {canReview && selected && (
                <ReviewDialog
                  action="create"
                  orderId={order.id}
                  item={selected}
                  onClose={() => setSelected(null)}
                  onSaved={() => { setSelected(null); setSaved(true); }}
                />
              )}

              <ul className="order-items">
                {order.items.map((item) => (
                  <li className="order-item" key={item.id}>
                    {item.primaryImageUrl
                      ? <img className="order-item__img" src={item.primaryImageUrl} alt="" />
                      : <div className="order-item__img order-item__img--placeholder" aria-hidden="true" />}
                    <div className="order-item__info">
                      <strong className="order-item__name">{item.productNameSnapshot}</strong>
                      <span className="order-item__variant">
                        {formatVariantDescription(item.variantOptionsSnapshot, item.variantSkuSnapshot)}
                      </span>
                      <div className="order-item__sub">
                        <span className="order-item__qty">SL: {item.quantity}</span>
                        {reviewControl(item)}
                      </div>
                    </div>
                    <b className="order-item__price">{money(item.lineTotal.amount)}</b>
                  </li>
                ))}
              </ul>
            </section>

            <section className="order-card">
              <div className="order-card__head">
                <h2><IconMapPin size={18} /> Thông tin giao hàng</h2>
              </div>
              <div className="order-shipping">
                <p className="order-shipping__recipient">
                  <strong>{order.recipientNameSnapshot}</strong>
                  <span>{order.recipientPhoneSnapshot}</span>
                </p>
                <p className="order-shipping__address">{order.deliveryAddressSnapshot}</p>
                {order.note && (
                  <p className="order-shipping__note">
                    <strong>Ghi chú:</strong> {order.note}
                  </p>
                )}
              </div>
            </section>
          </div>

          <aside className="order-detail__aside">
            <section className="order-card order-summary-card">
              <div className="order-card__head">
                <h2><IconReceipt size={18} /> Thanh toán</h2>
              </div>

              <dl className="order-totals">
                <div><dt>Tiền hàng</dt><dd>{money(order.merchandiseTotal.amount)}</dd></div>
                {order.shippingFee && <div><dt>Phí vận chuyển</dt><dd>{money(order.shippingFee.amount)}</dd></div>}
                {order.voucherDiscount.amount > 0 && (
                  <div className="order-totals__discount">
                    <dt>Voucher {order.voucher?.code}</dt>
                    <dd>-{money(order.voucherDiscount.amount)}</dd>
                  </div>
                )}
                {order.payment?.pointsUsedVnd > 0 && (
                  <div className="order-totals__discount">
                    <dt>Điểm đã dùng</dt>
                    <dd>-{money(order.payment.pointsUsedVnd)}</dd>
                  </div>
                )}
                <div className="order-totals__grand">
                  <dt>Tổng thanh toán</dt>
                  <dd>
                    {money(
                      order.payment?.pointsUsedVnd > 0 && order.payment.amountVnd != null
                        ? order.payment.amountVnd
                        : order.payableTotal.amount
                    )}
                  </dd>
                </div>
              </dl>

              {order.payment && (
                <div className="order-payment-status">
                  <span>{PAYMENT_STATUS_LABELS[order.payment.status] ?? order.payment.status}</span>
                  <strong>{order.payment.method} · {money(order.payment.amountVnd)}</strong>
                </div>
              )}

              <div className="order-detail__actions">
                {detail ? (
                  <>
                    {cancelMeta?.eligible && (
                      <CancelOrder order={order} online={cancelMeta.online} points={cancelMeta.points} />
                    )}
                    <Link className="order-btn order-btn--secondary" to="/">
                      Tiếp tục mua sắm
                    </Link>
                    <Link className="order-detail__back-link" to="/profile/orders">
                      ← Đơn hàng của tôi
                    </Link>
                  </>
                ) : (
                  <>
                    <Link className="order-btn order-btn--primary" to={`/orders/${order.id}`}>
                      Xem chi tiết đơn hàng
                    </Link>
                    <Link className="order-btn order-btn--secondary" to="/">
                      Tiếp tục mua sắm
                    </Link>
                  </>
                )}
              </div>
            </section>

            {detail && <OrderAftercare order={order} method={method} hideCancel />}
          </aside>
        </div>
      </div>
    </main>
  );
}
