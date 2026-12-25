// shortcut: percent is applied to the whole subtotal, so category-scoped vouchers may rank high; needs a backend estimate to be exact.
export function estimatedDiscount(v, subtotal) {
  const value = Number(v?.discountValue) || 0;
  if (v?.discountType !== "PERCENTAGE") return value;
  const raw = Math.floor((Number(subtotal) || 0) * value / 100);
  const rawCap = v.maximumDiscount && typeof v.maximumDiscount === "object"
    ? v.maximumDiscount.amount
    : v.maximumDiscount;
  const cap = rawCap == null || rawCap === "" ? NaN : Number(rawCap);
  return Number.isFinite(cap) ? Math.min(raw, cap) : raw;
}

// Usable vouchers first, then biggest saving for this cart on top.
export const sortVouchersByDiscount = (vouchers = [], subtotal = 0) =>
  [...(vouchers ?? [])].sort((a, b) =>
    (Number(Boolean(b?.applicable)) - Number(Boolean(a?.applicable)))
    || (estimatedDiscount(b, subtotal) - estimatedDiscount(a, subtotal)));
