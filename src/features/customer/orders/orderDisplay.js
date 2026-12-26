export const statusLabels = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  SHIPPING: 'Đang giao',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  FAILED: 'Thất bại',
};

export const money = (amount) => new Intl.NumberFormat('vi-VN').format(amount) + '₫';
export const orderDate = (value) => new Date(value).toLocaleDateString('vi-VN');

export function getCancelOrderEligibility(order, method) {
  const request = order.cancellationRequest;
  const online = order.payment?.method === 'VNPAY' || method?.code === 'VNPAY' || !!request;
  const points = order.payment?.pointsUsedVnd ?? order.pointsUsedVnd ?? 0;
  const eligible = order.status !== 'COMPLETED' &&
    (order.status === 'CONFIRMED' || (!online && order.status === 'PENDING')) &&
    (!request || request.state === 'REJECTED');
  return { request, online, points, eligible };
}
