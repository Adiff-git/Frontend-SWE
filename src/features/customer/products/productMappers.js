export function toProductListingBase(item) {
  return {
    id: item.id,
    name: item.name,
    image: item.primaryImageUrl,
    inStock: item.availability?.status === 'IN_STOCK',
  };
}

export function toProductCardBase(item) {
  const base = toProductListingBase(item);
  return {
    ...base,
    status: base.inStock ? 'Sẵn hàng' : 'Hết hàng',
    variantId: item.representativeVariantId,
  };
}
