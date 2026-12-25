import { expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VoucherPicker from '../../src/features/customer/checkout/VoucherPicker.jsx';
import { estimatedDiscount, sortVouchersByDiscount } from '../../src/features/customer/checkout/voucherDiscount.js';

const v = (code, extra) => ({ walletEntitlementId: code, code, title: code, applicable: true, minimumSubtotal: { amount: 0 }, discountType: 'FIXED_AMOUNT', discountValue: 0, ...extra });

it('caps percentage discounts, handles empty/null caps, and keeps fixed amounts', () => {
  expect(estimatedDiscount(v('P', { discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount: { amount: '150000' } }), 2050000)).toBe(150000);
  expect(estimatedDiscount(v('P', { discountType: 'PERCENTAGE', discountValue: 10 }), 2050000)).toBe(205000);
  expect(estimatedDiscount(v('P', { discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount: { amount: null } }), 2050000)).toBe(205000);
  expect(estimatedDiscount(v('P', { discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount: { amount: '' } }), 2050000)).toBe(205000);
  expect(estimatedDiscount(v('P', { discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount: '' }), 2050000)).toBe(205000);
  expect(estimatedDiscount(v('F', { discountValue: 100000 }), 2050000)).toBe(100000);
});

it('handles undefined vouchers list and undefined applicable flags safely', () => {
  expect(sortVouchersByDiscount(undefined, 100000)).toEqual([]);
  expect(sortVouchersByDiscount(null, 100000)).toEqual([]);
  const sorted = sortVouchersByDiscount([
    v('UNKNOWN', { applicable: undefined, discountValue: 900000 }),
    v('OK', { applicable: true, discountValue: 50000 }),
  ], 1000000);
  expect(sorted.map((item) => item.code)).toEqual(['OK', 'UNKNOWN']);
});

it('lists usable vouchers by biggest saving first, unusable ones last', async () => {
  const vouchers = [
    v('SMALL', { discountValue: 50000 }),
    v('DEAD', { discountValue: 900000, applicable: false, ineligibilityReason: 'VOUCHER_EXPIRED' }),
    v('PCT', { discountType: 'PERCENTAGE', discountValue: 10 }),
    v('BIG', { discountValue: 300000 }),
  ];
  render(<VoucherPicker vouchers={vouchers} selected={null} subtotal={2050000} onApplyCode={() => {}} onSelect={() => {}} />);
  await userEvent.click(screen.getByRole('button', { name: 'Thêm voucher' }));
  const codes = within(screen.getByRole('dialog')).getAllByRole('radio').slice(1).map((r) => r.closest('label').querySelector('strong').textContent);
  expect(codes).toEqual(['BIG', 'PCT', 'SMALL', 'DEAD']);
});
