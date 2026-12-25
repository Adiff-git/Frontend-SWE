import { describe, expect, it } from 'vitest';
import { estimatedDiscount, sortVouchersByDiscount } from '../../src/features/customer/checkout/voucherDiscount.js';

const pct = (maximumDiscount) => ({ discountType: 'PERCENTAGE', discountValue: 10, maximumDiscount });

describe('estimatedDiscount', () => {
  it('caps percentage vouchers by a money cap or a plain number', () => {
    expect(estimatedDiscount(pct({ amount: 30000 }), 1_000_000)).toBe(30000);
    expect(estimatedDiscount(pct(30000), 1_000_000)).toBe(30000);
  });

  it.each([[null], [undefined], [{ amount: null }], [{ amount: undefined }], [''], [{ amount: '' }]])(
    'ignores a missing cap (%j) instead of producing NaN or 0',
    (cap) => expect(estimatedDiscount(pct(cap), 1_000_000)).toBe(100000),
  );

  it('uses the fixed value for non-percentage vouchers', () => {
    expect(estimatedDiscount({ discountType: 'FIXED_AMOUNT', discountValue: 50000 }, 0)).toBe(50000);
  });
});

describe('sortVouchersByDiscount', () => {
  it('puts usable vouchers first, then the biggest saving', () => {
    const list = [
      { code: 'unusable-big', applicable: false, discountType: 'FIXED_AMOUNT', discountValue: 900000 },
      { code: 'small', applicable: true, discountType: 'FIXED_AMOUNT', discountValue: 10000 },
      { code: 'big', applicable: true, discountType: 'FIXED_AMOUNT', discountValue: 70000 },
    ];
    expect(sortVouchersByDiscount(list, 500000).map((v) => v.code)).toEqual(['big', 'small', 'unusable-big']);
  });

  it('keeps order sane when applicable is missing and tolerates no list', () => {
    const list = [
      { code: 'a', discountType: 'FIXED_AMOUNT', discountValue: 1 },
      { code: 'b', discountType: 'FIXED_AMOUNT', discountValue: 5 },
    ];
    expect(sortVouchersByDiscount(list, 0).map((v) => v.code)).toEqual(['b', 'a']);
    expect(sortVouchersByDiscount(undefined, 0)).toEqual([]);
  });
});
