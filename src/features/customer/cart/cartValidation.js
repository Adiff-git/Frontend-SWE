export const MAX_CART_QUANTITY = 999;

export function isValidQuantity(value) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_CART_QUANTITY;
}

export function normalizeQuantity(value) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return isValidQuantity(parsed) ? parsed : null;
}
