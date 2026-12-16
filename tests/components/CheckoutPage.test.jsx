import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CheckoutPage from '../../src/features/customer/checkout/CheckoutPage.jsx';
import { getCart, listPaymentMethods, placeOrder } from '../../src/features/customer/checkout/checkoutApi.js';

vi.mock('../../src/api/addresses.js', () => ({
  getAddresses: async () => [{ id: 1, recipientName: 'An' }],
}));

vi.mock('../../src/features/customer/checkout/checkoutApi.js', () => ({
  getCart: vi.fn(async () => ({
    selectedSubtotal: { amount: '100000' },
    voucherDiscount: { amount: '10000' },
    finalTotal: { amount: '90000' },
    items: [{ id: 1, selected: true, purchasable: true, quantity: 1 }],
  })),
  listPaymentMethods: vi.fn(async () => [
    { id: 2, code: 'CARD', name: 'Thẻ ngân hàng' },
    { id: 1, code: 'COD', name: 'Thanh toán khi nhận hàng' },
  ]),
  listVouchers: async () => ({ items: [] }),
  placeOrder: vi.fn(),
}));

it('keeps the delivery note editable and trims it on submission', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
  const note = await screen.findByLabelText(/Ghi chú giao hàng/);
  await user.type(note, ' Gọi trước ');
  expect(note).toHaveValue(' Gọi trước ');
  await user.click(screen.getByRole('button', { name: /XÁC NHẬN ĐẶT HÀNG/ }));
  expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ note: 'Gọi trước', paymentMethodId: 1 }));
});

it('adds shipping once to the discounted total and confirmation button', async () => {
  render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
  expect(await screen.findByText('30.000₫')).toBeVisible();
  expect(screen.getByText('120.000₫')).toBeVisible();
  expect(screen.getByRole('button', { name: /XÁC NHẬN ĐẶT HÀNG.*120\.000₫/ })).toBeEnabled();
});

it('allows retry after an initial checkout failure', async () => {
  getCart.mockRejectedValueOnce(new Error('offline'));
  render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải thông tin thanh toán');
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByLabelText(/Ghi chú giao hàng/)).toBeVisible();
});

it.each([
  ['Thanh toán khi nhận hàng', 1],
  ['Thẻ ngân hàng', 2],
])('goes directly to confirmation for %s', async (name, id) => {
  const user = userEvent.setup();
  placeOrder.mockResolvedValueOnce({ order: { id: 42, paymentMethodId: id } });
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<CheckoutPage />} />
        <Route path="/orders/42/confirmation" element={<h1>Confirmation</h1>} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByRole('radio', { name: /Thanh toán khi nhận hàng/ })).toBeChecked();
  await user.click(screen.getByText(name));
  await user.click(screen.getByRole('button', { name: /XÁC NHẬN ĐẶT HÀNG/ }));
  expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ paymentMethodId: id }));
  expect(await screen.findByText('Confirmation')).toBeVisible();
});

it('defaults to the first available method without COD', async () => {
  listPaymentMethods.mockResolvedValueOnce([{ id: 2, code: 'CARD' }]);
  render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
  expect(await screen.findByRole('radio', { name: /CARD/ })).toBeChecked();
  expect(screen.getByRole('button', { name: /XÁC NHẬN ĐẶT HÀNG/ })).toBeEnabled();
});

it('blocks checkout when no payment methods are available', async () => {
  listPaymentMethods.mockResolvedValueOnce([]);
  render(<MemoryRouter><CheckoutPage /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('chưa có phương thức thanh toán');
  expect(screen.getByRole('button', { name: /XÁC NHẬN ĐẶT HÀNG/ })).toBeDisabled();
});
