import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders';
import { api } from '../../src/api/client';
import OrdersScreen from '../../src/features/customer/orders/OrdersScreen';
import OrderConfirmationPage from '../../src/pages/Customer/OrderConfirmationPage';
import PointsWallet from '../../src/features/customer/account/PointsWallet';

afterEach(() => vi.restoreAllMocks());

function show(path) {
  renderWithProviders(
    <Routes>
      <Route path="/profile/orders" element={<OrdersScreen />} />
      <Route path="/orders/:orderId" element={<OrderConfirmationPage detail />} />
    </Routes>,
    { initialEntries: [path] },
  );
}

const order = {
  id: 501, orderNumber: 'ORD-501', status: 'CONFIRMED', placedAt: '2026-11-20T13:00:00Z',
  payableTotal: { amount: 120000 }, merchandiseTotal: { amount: 100000 },
  shippingFee: { amount: 20000 }, voucherDiscount: { amount: 0 }, items: [],
};

const paid = { ...order, payment: { method: 'VNPAY', status: 'PAID', amountVnd: 100000, pointsUsedVnd: 20000 } };
const request = { state: 'REQUESTED', reason: 'Đặt nhầm', requestedAt: order.placedAt };

it('requires a valid reason and blocks another VNPAY request while under review', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce(paid).mockResolvedValue({ ...paid, cancellationRequest: request });
  const post = vi.spyOn(api, 'post').mockResolvedValue(request);
  show('/orders/501');
  fireEvent.click(await screen.findByText('Yêu cầu hủy đơn'));
  expect(screen.getByText('Điểm đã dùng').nextElementSibling).toHaveTextContent('-20.000₫');
  expect(screen.getByText('Tổng thanh toán').nextElementSibling).toHaveTextContent('100.000₫');
  expect(screen.getByText(/Dự kiến hoàn 120.000 điểm/)).toBeVisible();
  const send = screen.getByText('Gửi yêu cầu');
  expect(send).toBeDisabled();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'other' } });
  const input = screen.getByRole('textbox');
  for (const value of ['   ', 'a'.repeat(501)]) {
    fireEvent.change(input, { target: { value } });
    expect(send).toBeDisabled();
  }
  fireEvent.change(input, { target: { value: '  Đặt nhầm  ' } });
  fireEvent.click(send);
  expect(await screen.findByText('Đang chờ duyệt yêu cầu hủy')).toBeVisible();
  expect(post).toHaveBeenCalledWith('/api/me/orders/501/cancel', { reason: request.reason });
  expect(screen.queryByText('Yêu cầu hủy đơn')).toBeNull();
});

it('previews only spent points for COD and allows an empty reason', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ ...order, payment: {
    method: 'COD', status: 'UNPAID', amountVnd: 100000, pointsUsedVnd: 20000,
  } });
  show('/orders/501');
  fireEvent.click(await screen.findByText('Hủy đơn hàng'));
  expect(screen.getByText(/Dự kiến hoàn 20.000 điểm/)).toBeVisible();
  expect(screen.getByText('Xác nhận hủy')).toBeEnabled();
});

it('allows another request after rejection while still confirmed', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ ...paid, cancellationRequest: {
    ...request, state: 'REJECTED', rejectionReason: 'Cần bổ sung thông tin', decidedAt: order.placedAt,
  } });
  show('/orders/501');
  expect(await screen.findByText(/Cần bổ sung thông tin/)).toBeVisible();
  expect(screen.getByText('Yêu cầu hủy đơn')).toBeEnabled();
});

it('displays the approved points credit with a wallet link', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ ...paid, status: 'CANCELLED',
    payment: { ...paid.payment, status: 'REFUNDED' },
    cancellationRequest: { ...request, state: 'REFUNDED', creditedVnd: 120000 } });
  show('/orders/501');
  expect(await screen.findByText(/Đã cộng 120.000 điểm/)).toBeVisible();
  expect(screen.getByText('Ví điểm')).toHaveAttribute('href', '/profile/points');
});

it('directs completed orders to physical branches', async () => {
  vi.spyOn(api, 'get').mockImplementation(async path => {
    if (path === '/api/store') return { branches: [{ name: 'Chi nhánh A', address: '123 Nguyễn Huệ', phone: '0900000000' }] };
    if (path === '/api/me/reviews') return { items: [], totalPages: 1 };
    return { ...paid, status: 'COMPLETED' };
  });
  show('/orders/501');
  fireEvent.click(await screen.findByText('Xem địa chỉ cửa hàng'));
  expect(await screen.findByText('123 Nguyễn Huệ')).toBeVisible();
  expect(screen.queryByText('Yêu cầu hủy đơn')).toBeNull();
});

it('shows signed wallet transactions and paginates the ledger', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (path, params) => {
    if (path === '/api/me/points') return { balanceVnd: 90000 };
    const entry = params.page ? { type: 'ORDER_SPEND', amountVnd: -30000 } :
      { type: 'ORDER_REFUND', amountVnd: 120000, orderId: 501 };
    return { items: [{ ...entry, balanceAfterVnd: 90000, createdAt: order.placedAt }], totalPages: 2 };
  });
  renderWithProviders(<PointsWallet />);
  expect(await screen.findByText('+120.000 điểm')).toBeVisible();
  expect(screen.getByText('Xem đơn hàng #501')).toHaveAttribute('href', '/orders/501');
  fireEvent.click(screen.getByText('Trang sau'));
  expect(await screen.findByText('-30.000 điểm')).toBeVisible();
  expect(screen.getByText('Trang sau')).toBeDisabled();
});

it('loads real summary fields and resets pagination on a status change', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    items: [{ ...order, itemPreview: [], itemCount: 4, remainingItemCount: 1 }], totalPages: 2,
  });
  show('/profile/orders');
  expect(await screen.findByText('#ORD-501')).toBeInTheDocument();
  expect(screen.getByText('Xem chi tiết')).toHaveAttribute('href', '/orders/501');
  fireEvent.click(screen.getByText('Trang sau'));
  await waitFor(() => expect(get).toHaveBeenCalledWith('/api/me/orders', { page: 1, size: 20, status: undefined }));
  fireEvent.click(screen.getByText('Đã hoàn thành'));
  await waitFor(() => expect(get).toHaveBeenCalledWith('/api/me/orders', { page: 0, size: 20, status: 'COMPLETED' }));
});

it('requires confirmation and refreshes the status after cancellation', async () => {
  vi.spyOn(api, 'get').mockResolvedValueOnce(order).mockResolvedValue({ ...order, status: 'CANCELLED' });
  const post = vi.spyOn(api, 'post').mockResolvedValue(null);
  show('/orders/501');
  fireEvent.click(await screen.findByText('Hủy đơn hàng'));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Xác nhận hủy'));
  expect(await screen.findByText(/Đã hủy/)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('/api/me/orders/501/cancel');
  expect(screen.queryByText('Hủy đơn hàng')).toBeNull();
});
