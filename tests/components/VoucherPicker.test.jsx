import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { makeRawWalletPage } from '../mocks/cartFixtures.js';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { toVoucherView } from '../../src/features/customer/cart/cartMappers.js';
import VoucherPicker from '../../src/features/customer/cart/VoucherPicker.jsx';

describe('Voucher picker', () => {
  it('accepts a trimmed code with an empty wallet', async () => {
    const user = userEvent.setup();
    const onApplyCode = vi.fn();
    renderWithProviders(<VoucherPicker onApplyCode={onApplyCode} />);
    await user.click(screen.getByRole('button', { name: 'Thêm voucher' }));
    const input = screen.getByLabelText('Mã giảm giá');
    await user.type(input, '  ');
    const button = screen.getByRole('button', { name: 'Áp dụng mã' });
    expect(button).toBeDisabled();
    await user.type(input, 'welcome10 ');
    await user.click(button);
    expect(onApplyCode).toHaveBeenCalledWith({ code: 'welcome10' });
    expect(input).toHaveValue('');
  });

  it('applies only eligible mocked vouchers and can remove the applied voucher', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onRemove = vi.fn();
    const entries = makeRawWalletPage().items.map(toVoucherView);

    renderWithProviders(
      <VoucherPicker
        entries={entries}
        appliedVoucher={{ code: 'GIAM5TR', walletEntitlementId: 7 }}
        onApply={onApply}
        onRemove={onRemove}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Đổi voucher' }));
    const applyButtons = screen.getAllByRole('button', { name: /^(Áp dụng|Đang áp dụng)$/ });
    expect(applyButtons.at(-1)).toBeDisabled();
    expect(screen.getByText('Mã giảm giá đã hết hạn')).toBeInTheDocument();

    await user.click(applyButtons[0]);
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    await user.click(screen.getByRole('button', { name: 'Bỏ mã GIAM5TR' }));

    expect(onApply).toHaveBeenCalledWith({ walletEntitlementId: 7 });
    expect(onRemove).toHaveBeenCalled();
  });

  it('lists usable vouchers by biggest saving for the cart first', async () => {
    const user = userEvent.setup();
    const v = (code, extra) => ({ walletEntitlementId: code, code, title: code, discountText: '', applicable: true, discountType: 'FIXED_AMOUNT', discountValue: 0, maximumDiscount: null, ...extra });
    const entries = [
      v('SMALL', { discountValue: 50000 }),
      v('DEAD', { discountValue: 9000000, applicable: false }),
      v('PCT', { discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount: '1000000' }),
      v('BIG', { discountValue: 300000 }),
    ];
    renderWithProviders(<VoucherPicker entries={entries} subtotal="2050000" />);
    await user.click(screen.getByRole('button', { name: 'Thêm voucher' }));
    const codes = screen.getAllByRole('article').map((item) => item.querySelector('strong').textContent);
    expect(codes).toEqual(['BIG', 'PCT', 'SMALL', 'DEAD']);
  });
});
