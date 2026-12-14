import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import CheckoutPage from '../../src/features/customer/checkout/CheckoutPage.jsx';
import { placeOrder } from '../../src/features/customer/checkout/checkoutApi.js';

vi.mock('../../src/api/addresses.js', () => ({
  getAddresses: async () => [{ id: 1, recipientName: 'An' }],
}));

vi.mock('../../src/features/customer/checkout/checkoutApi.js', () => ({
  getCart: async () => ({ items: [{ id: 1, selected: true, purchasable: true, quantity: 1 }] }),
  listPaymentMethods: async () => [{ id: 1 }],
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
  expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ note: 'Gọi trước' }));
});
