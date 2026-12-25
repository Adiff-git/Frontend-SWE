export const CART_CHANGED = 'cart:changed';
export const notifyCartChanged = () => window.dispatchEvent(new Event(CART_CHANGED));