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
