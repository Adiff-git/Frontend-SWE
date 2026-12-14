import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../../src/api/client';
import OrdersScreen from '../../src/features/customer/orders/OrdersScreen';
import OrderConfirmationPage from '../../src/pages/Customer/OrderConfirmationPage';

afterEach(() => vi.restoreAllMocks());

function show(path) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/profile/orders" element={<OrdersScreen />} />
          <Route path="/orders/:orderId" element={<OrderConfirmationPage detail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const order = {
  id: 501, orderNumber: 'ORD-501', status: 'CONFIRMED', placedAt: '2026-11-20T13:00:00Z',
  payableTotal: { amount: 120000 }, merchandiseTotal: { amount: 100000 },
  shippingFee: { amount: 20000 }, voucherDiscount: { amount: 0 }, items: [],
};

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
