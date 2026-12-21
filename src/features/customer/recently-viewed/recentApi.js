import { api, assertSession } from '../../../api/client';
import { toProductListingBase } from '../products/productMappers';

function toRecentCard({ product }) {
  const minimum = product.priceRange?.minimum?.pricing?.effectivePrice?.amount;
  const maximum = product.priceRange?.maximum?.pricing?.effectivePrice?.amount;
  const amount = minimum ?? product.displayPrice?.amount;
  const prefix = Number(maximum) > Number(minimum) ? 'Từ ' : '';
  const stock = product.availability?.status;
  return {
    ...toProductListingBase(product),
    price: amount == null ? null : prefix + Number(amount).toLocaleString('vi-VN') + '₫',
    status: stock === 'IN_STOCK' ? 'Còn hàng' : stock === 'OUT_OF_STOCK' ? 'Hết hàng' : '',
  };
}

export async function loadRecent({ pageParam = 0, signal }, limit, generation) {
  assertSession(generation);
  const { items, page, totalPages } = await api.get('/api/me/recently-viewed', {
    page: pageParam, size: limit,
  }, { signal });
  assertSession(generation);
  return {
    cards: items.map(toRecentCard),
    next: page + 1 < totalPages ? page + 1 : undefined,
  };
}
