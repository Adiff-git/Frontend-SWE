import { api, assertSession } from '../../../api/client';
import { getProductDetail } from '../../../api/products';

async function loadCard(id, signal) {
  let product;
  try {
    product = await getProductDetail(id, { signal });
  } catch (error) {
    if ([403, 404, 410].includes(error.status)) return null;
    throw error;
  }
  const variants = product.variants ?? [];
  const prices = variants.map(v => v.sellingPrice?.amount)
    .filter(value => value != null && value !== '').map(Number).filter(Number.isFinite);
  const minimum = Math.min(...prices);
  const available = variants.some(v => v.availability?.status === 'IN_STOCK');
  const soldOut = variants.length && variants.every(v => v.availability?.status === 'OUT_OF_STOCK');
  return {
    id, name: product.name,
    image: product.primaryImageUrl || product.images?.find(image => image.url)?.url,
    price: prices.length ? (Math.max(...prices) > minimum ? 'Từ ' : '') + minimum.toLocaleString('vi-VN') + '₫' : null,
    status: available ? 'Còn hàng' : soldOut ? 'Hết hàng' : '',
  };
}

export async function loadRecent({ pageParam, signal }, limit, generation) {
  const seen = new Set(pageParam?.seen);
  const pending = [...(pageParam?.pending ?? [])];
  let page = pageParam?.page ?? 0;
  let more = pageParam?.more ?? true;
  const cards = [];

  // Event pages can contain repeated views and products no longer in the catalog.
  while (cards.length < limit && (more || pending.length)) {
    assertSession(generation);
    signal.throwIfAborted();
    if (!pending.length) {
      const result = await api.get('/api/me/behavior', {
        eventType: 'PRODUCT_VIEW', page, size: 50,
      }, { signal });
      for (const { productId } of result.items) {
        if (!productId || seen.has(productId)) continue;
        seen.add(productId);
        pending.push(productId);
      }
      page += 1;
      more = page < result.totalPages;
    }
    const batch = pending.splice(0, Math.min(5, limit - cards.length));
    const products = await Promise.all(batch.map(id => loadCard(id, signal)));
    cards.push(...products.filter(Boolean));
  }
  assertSession(generation);
  const next = more || pending.length ? { page, more, pending, seen: [...seen] } : undefined;
  return { cards, next };
}
