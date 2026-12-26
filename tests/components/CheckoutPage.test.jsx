import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import { authenticatedAuthValue } from '../mocks/authFixtures.js';
import { cartQueryKey } from '../../src/features/customer/cart/cartQueries.js';
import CheckoutPage from '../../src/features/customer/checkout/CheckoutPage.jsx';
import PaymentReturnPage from '../../src/features/customer/checkout/PaymentReturnPage.jsx';
import { getPayment, verifyReturn } from '../../src/features/customer/checkout/checkoutApi.js';
import { paymentLink } from '../../src/features/customer/checkout/paymentLink.js';
import { applyVoucher, listVouchers, getCart, listPaymentMethods, placeOrder } from '../../src/features/customer/checkout/checkoutApi.js';

function renderWithAppProviders(ui, initialEntries) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authenticatedAuthValue}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

vi.mock('../../src/api/addresses.js', () => ({
  getAddresses: async () => [{ id: 1, recipientName: 'An' }],
}));

vi.mock('../../src/features/customer/checkout/checkoutApi.js', () => ({
  getStore: async () => ({ shippingFee: 30000 }),
  getPayment: vi.fn(),
  verifyReturn: vi.fn(),
  getPoints: async () => ({ balanceVnd: 120000 }),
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
  applyVoucher: vi.fn(),
  listVouchers: vi.fn(async () => ({ items: [] })),
  placeOrder: vi.fn(),
}));

it('checks the VNPAY cash minimum after points and opens a resumable session', async () => {
  const user = userEvent.setup();
  listPaymentMethods.mockResolvedValueOnce([{ id: 3, code: 'VNPAY' }]);
  placeOrder.mockResolvedValueOnce({ paymentId: 7, status: 'RECONCILING' });
  const { queryClient } = renderWithAppProviders(<Routes>
    <Route path="/" element={<CheckoutPage />} />
    <Route path="/checkout/payments/7" element={<p>Session</p>} />
  </Routes>);
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const input = await screen.findByLabelText(/Dùng điểm/);
  await user.type(input, '115001');
  const pay = screen.getByRole('button', { name: 'Đặt hàng' });
  expect(pay).toBeDisabled();
  await user.clear(input);
  await user.type(input, '115000');
  expect(pay).toBeEnabled();
  expect(screen.getByText('5.000₫')).toBeInTheDocument();
  await user.click(pay);
  expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ pointsToUse: 115000, paymentMethodId: 3 }));
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: cartQueryKey('user-1', 1) });
  expect(await screen.findByText('Session')).toBeVisible();
});

function renderReturn() {
  return renderWithAppProviders(
    <Routes>
      <Route path="/checkout/return" element={<PaymentReturnPage />} />
      <Route path="/checkout/payments/:paymentId" element={<PaymentReturnPage />} />
      <Route path="/orders/42/confirmation" element={<p>Success</p>} />
    </Routes>,
    ['/checkout/return?vnp_TxnRef=abc'],
  );
}

it('requires verification before following a callback payment ID', async () => {
  verifyReturn.mockResolvedValueOnce({ verified: false, paymentId: 7 });
  getPayment.mockClear();
  renderReturn();
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xác minh');
  expect(getPayment).not.toHaveBeenCalled();
});

it('uses authenticated status even if the return reports success and invalidates cart query', async () => {
  verifyReturn.mockResolvedValueOnce({ verified: true, paymentId: 7, status: 'ORDER_CREATED' });
  getPayment.mockResolvedValueOnce({ paymentId: 7, status: 'RECONCILING', amountVnd: 5000 })
    .mockResolvedValueOnce({ paymentId: 7, status: 'ORDER_CREATED', orderId: 42 });
  const { queryClient } = renderReturn();
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  expect(await screen.findByText(/Đang đối soát/)).toBeVisible();
  expect(verifyReturn).toHaveBeenLastCalledWith('?vnp_TxnRef=abc');
  expect(getPayment).toHaveBeenLastCalledWith('7');
  await userEvent.click(screen.getByText('Kiểm tra lại'));
  expect(await screen.findByText('Success')).toBeVisible();
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: cartQueryKey('user-1', 1) });
});

it.each([
  ['FAILED', /không thành công/],
  ['EXPIRED', /đã hết hạn/],
  ['PAYMENT_REVIEW', /đang được kiểm tra/],
  ['RECOVERY_CREDITED', /Khoản hoàn/],
])('shows %s without treating it as an order', async (status, message) => {
  verifyReturn.mockResolvedValueOnce({ verified: true, paymentId: 7 });
  getPayment.mockResolvedValueOnce({ paymentId: 7, status, amountVnd: 5000 });
  renderReturn();
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.queryByText('Success')).toBeNull();
});

it('allows points on COD and rejects balances above the order total', async () => {
  const user = userEvent.setup();
  renderWithAppProviders(<CheckoutPage />);
  const input = await screen.findByLabelText(/Dùng điểm/);
  await user.type(input, '120001');
  const submit = screen.getByRole('button', { name: 'Đặt hàng' });
  expect(submit).toBeDisabled();
  await user.clear(input);
  await user.type(input, '10000');
  expect(submit).toBeEnabled();
  expect(screen.getByText('110.000₫')).toBeInTheDocument();
  await user.click(submit);
  expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ pointsToUse: 10000, paymentMethodId: 1 }));
});

it('offers only unexpired HTTPS payment links while awaiting payment', () => {
  const session = { status: 'AWAITING_PAYMENT', paymentUrl: 'https://example.com/pay', expiresAt: '2099-01-01T00:00:00Z' };
  expect(paymentLink(session)).toBe(session.paymentUrl);
  expect(paymentLink({ ...session, status: 'FAILED' })).toBeNull();
  expect(paymentLink({ ...session, paymentUrl: 'javascript:void(0)' })).toBeNull();
  expect(paymentLink({ ...session, expiresAt: '2000-01-01T00:00:00Z' })).toBeNull();
});

it('keeps the delivery note editable and trims it on submission', async () => {
  const user = userEvent.setup();
  renderWithAppProviders(<CheckoutPage />);
  const note = await screen.findByLabelText(/Ghi chú giao hàng/);
  await user.type(note, ' Gọi trước ');
  expect(note).toHaveValue(' Gọi trước ');
  await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
  expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ note: 'Gọi trước', paymentMethodId: 1 }));
});

it('adds shipping once to the discounted total', async () => {
  renderWithAppProviders(<CheckoutPage />);
  expect(await screen.findByText('30.000₫')).toBeVisible();
  expect(screen.getByText('120.000₫')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Đặt hàng' })).toBeEnabled();
});

it('allows retry after an initial checkout failure', async () => {
  getCart.mockRejectedValueOnce(new Error('offline'));
  renderWithAppProviders(<CheckoutPage />);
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
  const { queryClient } = renderWithAppProviders(
    <Routes>
      <Route path="/" element={<CheckoutPage />} />
      <Route path="/orders/42/confirmation" element={<h1>Confirmation</h1>} />
    </Routes>,
  );
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  expect(await screen.findByRole('radio', { name: /Thanh toán khi nhận hàng/ })).toBeChecked();
  await user.click(screen.getByText(name));
  await user.click(screen.getByRole('button', { name: 'Đặt hàng' }));
  expect(placeOrder).toHaveBeenLastCalledWith(expect.objectContaining({ paymentMethodId: id }));
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: cartQueryKey('user-1', 1) });
  expect(await screen.findByText('Confirmation')).toBeVisible();
});

it('defaults to the first available method without COD', async () => {
  listPaymentMethods.mockResolvedValueOnce([{ id: 2, code: 'CARD' }]);
  renderWithAppProviders(<CheckoutPage />);
  expect(await screen.findByRole('radio', { name: /CARD/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Đặt hàng' })).toBeEnabled();
});

it('blocks checkout when no payment methods are available', async () => {
  listPaymentMethods.mockResolvedValueOnce([]);
  renderWithAppProviders(<CheckoutPage />);
  expect(await screen.findByText(/chưa có phương thức thanh toán/i)).toBeVisible();
  expect(screen.getByText(/Vui lòng chọn phương thức thanh toán/i)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Đặt hàng' })).toBeDisabled();
});

it('refreshes the wallet and preserves the discount after a rejected replacement', async () => {
  const user = userEvent.setup();
  const voucher = { walletEntitlementId: 7, code: 'SAVE', applicable: true, minimumSubtotal: { amount: 0 }, discountValue: 20000 };
  listVouchers.mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({ items: [voucher] });
  applyVoucher.mockResolvedValueOnce({
    ...await getCart(), voucher, voucherDiscount: { amount: 20000 }, finalTotal: { amount: 80000 },
  }).mockRejectedValueOnce({ code: 'VOUCHER_CODE_INVALID' });
  renderWithAppProviders(<CheckoutPage />);
  await user.click(await screen.findByRole('button', { name: 'Thêm voucher' }));
  const input = await screen.findByLabelText('Mã giảm giá');
  await user.type(input, 'save{Enter}');
  expect(applyVoucher).toHaveBeenCalledWith({ code: 'save' });
  const option = await screen.findByRole('radio', { name: /SAVE/ });
  expect(option).toBeChecked();
  await user.type(input, 'bad{Enter}');
  expect(await screen.findByText(/Mã giảm giá không hợp lệ/)).toBeInTheDocument();
  expect(input).toHaveValue('bad');
  expect(option).toBeChecked();
  expect(screen.getByText('-20.000₫')).toBeInTheDocument();
});

it('still applies saved vouchers by wallet ID', async () => {
  const user = userEvent.setup();
  const voucher = { walletEntitlementId: 9, code: 'OWNED', applicable: true, minimumSubtotal: { amount: 0 }, discountValue: 10000 };
  listVouchers.mockResolvedValueOnce({ items: [voucher] });
  applyVoucher.mockResolvedValueOnce({ ...await getCart(), voucher });
  renderWithAppProviders(<CheckoutPage />);
  await user.click(await screen.findByRole('button', { name: 'Thêm voucher' }));
  const option = await screen.findByRole('radio', { name: /OWNED/ });
  await user.click(option);
  expect(applyVoucher).toHaveBeenLastCalledWith({ walletEntitlementId: 9 });
  expect(option).toBeChecked();
});
