import { useContext, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { QueryClientContext } from "@tanstack/react-query";
import { AuthContext } from "../auth/authContext";
import { cartQueryKey } from "../cart/cartQueries.js";
import { getPayment, verifyReturn } from "./checkoutApi.js";
import { paymentLink } from "./paymentLink.js";
import "../storefront/StorefrontPage.css";
import "./CheckoutPage.css";

const messages = {
  AWAITING_PAYMENT: "Đang chờ thanh toán",
  RECONCILING: "Đang đối soát giao dịch",
  PAYMENT_REVIEW: "Giao dịch đang được kiểm tra. Vui lòng không thanh toán lại.",
  FAILED: "Thanh toán không thành công",
  EXPIRED: "Phiên thanh toán đã hết hạn",
  RECOVERY_CREDITED: "Không thể tạo đơn hàng. Khoản hoàn đã được cộng vào tài khoản điểm.",
  ORDER_CREATED: "Đơn hàng đã được tạo",
};

export default function PaymentReturnPage() {
  const { paymentId } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useContext(QueryClientContext);
  const auth = useContext(AuthContext);
  const userId = auth?.user?.id;
  const generation = auth?.generation;
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let timer;
    let polls = 0;
    async function check() {
      try {
        if (!paymentId) {
          const result = search && await verifyReturn(search);
          if (cancelled) return;
          if (!result?.verified || !result.paymentId) {
            setError("Không thể xác minh giao dịch VNPAY. Vui lòng kiểm tra đơn hàng trước khi thanh toán lại.");
            return;
          }
          // Discard provider parameters. Only the authenticated session determines success.
          navigate(`/checkout/payments/${result.paymentId}`, { replace: true });
          return;
        }
        if (!/^[1-9]\d*$/.test(paymentId)) {
          setError("Mã thanh toán không hợp lệ.");
          return;
        }
        const current = await getPayment(paymentId);
        if (cancelled) return;
        const orderId = current.orderId ?? current.receipt?.order?.id;
        if (current.status === "ORDER_CREATED" && orderId) {
          if (queryClient && userId) {
            queryClient.invalidateQueries({ queryKey: cartQueryKey(userId, generation) });
          }
          navigate(`/orders/${orderId}/confirmation`, {
            replace: true, state: { receipt: current.receipt },
          });
          return;
        }
        setSession(current);
        if (["AWAITING_PAYMENT", "RECONCILING"].includes(current.status) && ++polls < 40) {
          timer = setTimeout(check, 3000);
        }
      } catch {
        if (!cancelled) setError("Không thể kiểm tra thanh toán. Vui lòng thử lại.");
      }
    }
    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [paymentId, search, navigate, attempt, queryClient, userId, generation]);

  const current = String(session?.paymentId) === paymentId ? session : null;
  const url = paymentLink(current);
  const failed = ["FAILED", "EXPIRED"].includes(current?.status);
  return <main className="storefront checkout-page">
    <section className="checkout-page__container payment-result">
      <h1>Thanh toán VNPAY</h1>
      {error ? <p role="alert">{error}</p> : <p role="status">
        {current ? messages[current.status] : "Đang kiểm tra giao dịch…"}
      </p>}
      {current && !error && <>
        <p>Giao dịch #{current.paymentId} · {current.amountVnd.toLocaleString("vi-VN")}₫</p>
        {current.creditedVnd != null && <p>Đã hoàn {current.creditedVnd.toLocaleString("vi-VN")} điểm</p>}
        {url && <a href={url}>Tiếp tục thanh toán qua VNPAY</a>}
        {failed && <Link to="/cart">Quay lại giỏ hàng</Link>}
        {current.status === "RECOVERY_CREDITED" && <Link to="/profile/points">Xem ví điểm</Link>}
      </>}
      {(error || (current && !failed && current.status !== "RECOVERY_CREDITED")) &&
        <button type="button" onClick={() => {
          setError("");
          setSession(null);
          setAttempt((n) => n + 1);
        }}>Kiểm tra lại</button>}
      <Link to="/profile/orders">Xem đơn hàng của tôi</Link>
    </section>
  </main>;
}
