export const MIN_COMPARE = 2; // backend rejects fewer than 2
export const MAX_COMPARE = 3; // UI limit (backend allows 4)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// "?ids=uuid1,uuid2,uuid3" -> up to 3 distinct, valid, lowercase UUIDs
export function parseComparisonIds(raw) {
  if (!raw) return [];
  const ids = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => UUID_RE.test(s));
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

// attribute value cell: { raw, amount, unit } | null
function formatValue(cell) {
  if (!cell) return '—';
  if (cell.amount !== null && cell.amount !== undefined) {
    return cell.unit ? `${cell.amount} ${cell.unit}` : String(cell.amount);
  }
  const raw = cell.raw;
  if (raw === null || raw === undefined || raw === '') return '—';
  if (typeof raw === 'boolean') return raw ? 'Có' : 'Không';
  if (typeof raw === 'object') return JSON.stringify(raw);
  return String(raw);
}

// ProductComparison (API) -> array of the shape ComparisonProductCard consumes.
// attributes[].values[i] lines up with products[i].
export function toComparisonProducts({ products, attributes }) {
  return products.map((p, i) => {
    const inStock = p.stockStatus === 'IN_STOCK';
    return {
      id: p.productId,
      variantId: p.variantId, // for POST /api/me/cart/items later
      sku: p.sku,
      name: p.name,
      brand: p.brand?.name ?? null,
      categoryId: p.category?.id ?? null,
      price: Number(p.sellingPrice.amount),
      originalPrice: Number(p.originalPrice.amount),
      image: p.primaryImageUrl,
      averageRating: p.averageRating,
      reviewCount: p.reviewCount,
      specs: attributes.map((a) => ({ label: a.label, value: formatValue(a.values[i]) })),
      availability: inStock ? 'Còn hàng' : 'Hết hàng',
      available: inStock,
    };
  });
}

// ProductSearchListingItem (GET /api/products) -> picker card
export function toCandidate(item) {
  const price = item.displayPrice ? Number(item.displayPrice.amount) : null;
  const original = item.pricing?.originalPrice ? Number(item.pricing.originalPrice.amount) : null;
  return {
    id: item.id,
    name: item.name,
    image: item.primaryImageUrl,
    price,
    oldPrice: price !== null && original !== null && original > price ? original : null,
    inStock: item.availability?.status === 'IN_STOCK',
  };
}