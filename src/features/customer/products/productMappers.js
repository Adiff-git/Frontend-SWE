export function toProductListingBase(item) {
  return {
    id: item.id,
    name: item.name,
    image: item.primaryImageUrl,
    inStock: item.availability?.status === 'IN_STOCK',
  };
}

export function toProductCardBase(item, formatPrice = Number) {
  const base = toProductListingBase(item);
  const { pricing } = item;
  const amount = pricing?.effectivePrice?.amount ?? item.displayPrice?.amount;
  const original = Number(pricing?.originalPrice?.amount);
  const percentage = Number(pricing?.salePercentage);
  const discounted = amount != null && original > Number(amount);
  return {
    ...base,
    price: amount == null ? null : formatPrice(amount),
    oldPrice: discounted ? formatPrice(original) : null,
    badge: discounted && percentage > 0 ? `-${percentage}%` : null,
    status: base.inStock ? 'Sẵn hàng' : 'Hết hàng',
    variantId: item.representativeVariantId,
  };
}
