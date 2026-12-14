import { Link, useLocation, useParams } from "react-router-dom";
import useOrder from "../../features/customer/orders/useOrder.js";
import OrderConfirmation from "../../features/customer/orders/OrderConfirmation.jsx";

export default function OrderConfirmationPage({ detail = false }) {
  const { orderId } = useParams();
  const { state } = useLocation();
  const { order, loading, error, notFound } = useOrder(orderId);
  // Only present when arriving straight from checkout
  const skippedItems = detail ? [] : state?.receipt?.skippedItems ?? [];

  if (loading) return <main className="storefront"><p role="status">Đang tải đơn hàng...</p></main>;
  if (notFound) return <main className="storefront"><p>Không tìm thấy đơn hàng.</p><Link to="/">Về trang chủ</Link></main>;
  if (error) return <main className="storefront"><p role="alert">Không thể tải đơn hàng, vui lòng thử lại.</p></main>;

  return <OrderConfirmation key={orderId} detail={detail} order={order} skippedItems={skippedItems} />;
}
