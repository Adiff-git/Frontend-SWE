// shortcut: percent is applied to the whole subtotal, so category-scoped vouchers may rank high; needs a backend estimate to be exact.
export function estimatedDiscount(v, subtotal) {
  const value = Number(v.discountValue) || 0;
  if (v.discountType !== "PERCENTAGE") return value;
  const raw = Math.floor((Number(subtotal) || 0) * value / 100);
  const cap = v.maximumDiscount?.amount ?? v.maximumDiscount;
  return cap == null ? raw : Math.min(raw, Number(cap));
}

// Usable vouchers first, then biggest saving for this cart on top.
export const sortVouchersByDiscount = (vouchers, subtotal) => [...vouchers].sort((a, b) =>
  (b.applicable - a.applicable) || (estimatedDiscount(b, subtotal) - estimatedDiscount(a, subtotal)));
