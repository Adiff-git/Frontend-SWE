import { api, ApiError } from '../../api/client';
import { getMockAssistantResponse } from './mockAssistant';

export const MAX_CHAT_MESSAGE_LENGTH = 4000;
export const MAX_CHAT_HISTORY_MESSAGES = 20;
export const MAX_PRODUCT_CARDS = 3;
export const MAX_PENDING_ACTIONS = 3;
export const CHAT_TIMEOUT_MS = 40_000;

export function isMockAssistantEnabled() {
  return typeof import.meta !== 'undefined' && import.meta.env?.VITE_ENABLE_MOCK === 'true';
}

export function formatVndPrice(price) {
  if (!price || price.amount === null || price.amount === undefined) return 'Liên hệ';
  const numeric = Number(price.amount);
  if (!Number.isFinite(numeric)) return String(price.amount);
  return `${new Intl.NumberFormat('vi-VN').format(numeric)} ₫`;
}

export function normalizeAssistantProduct(item) {
  if (!item || typeof item !== 'object' || !item.id) return null;
  return {
    id: String(item.id),
    name: item.name || 'Sản phẩm',
    primaryImageUrl: item.primaryImageUrl || item.imageUrl || null,
    displayPrice: item.displayPrice || item.price || null,
    availability: item.availability || null,
  };
}

export function normalizePendingAction(item) {
  if (!item || typeof item !== 'object') return null;
  const actionType = item.actionType || item.action_type;
  if (!['ADD_TO_CART', 'APPLY_VOUCHER', 'PLACE_ORDER'].includes(actionType)) return null;
  if (typeof item.summary !== 'string' || !item.summary.trim()) return null;
  return {
    actionType,
    requiresConfirmation: true,
    summary: item.summary.trim(),
    payload: item.payload && typeof item.payload === 'object' ? item.payload : {},
  };
}

export function normalizeAssistantResponse(data) {
  if (!data || typeof data !== 'object' || typeof data.answer !== 'string' || !data.answer.trim()) {
    throw new ApiError(502, 'Phản hồi từ trợ lý AI không hợp lệ.', { code: 'CONTRACT_MISMATCH' });
  }
  const products = Array.isArray(data.products)
    ? data.products.map(normalizeAssistantProduct).filter(Boolean).slice(0, MAX_PRODUCT_CARDS)
    : [];
  const recommendedProductIds = Array.isArray(data.recommendedProductIds)
    ? data.recommendedProductIds.filter((id) => typeof id === 'string' && id.trim()).slice(0, MAX_PRODUCT_CARDS)
    : [];
  const rawActions = data.pendingActions ?? data.pending_actions;
  const pendingActions = Array.isArray(rawActions)
    ? rawActions.map(normalizePendingAction).filter(Boolean).slice(0, MAX_PENDING_ACTIONS)
    : [];
  return {
    requestId: data.requestId ?? null,
    sessionId: data.sessionId ?? null,
    answer: data.answer,
    catalogVerified: Boolean(data.catalogVerified),
    recommendedProductIds,
    products,
    pendingActions,
  };
}

export async function executePendingAction(action, { useMock = isMockAssistantEnabled() } = {}) {
  if (!action) throw new ApiError(400, 'Hành động không hợp lệ.');
  if (action.actionType === 'PLACE_ORDER') {
    return { navigateTo: '/checkout', state: action.payload };
  }
  if (useMock) {
    return { ok: true, mocked: true };
  }
  if (action.actionType === 'ADD_TO_CART') {
    return api.post('/api/me/cart/items', action.payload);
  }
  if (action.actionType === 'APPLY_VOUCHER') {
    return api.put('/api/me/cart/voucher', action.payload);
  }
  throw new ApiError(400, 'Loại hành động không được hỗ trợ.');
}

export async function sendAssistantMessage(
  { message, sessionId = null, history = [] },
  { signal, attempt = 0, useMock = isMockAssistantEnabled() } = {},
) {
  if (useMock) {
    const mockData = await getMockAssistantResponse(message, { signal, attempt, sessionId });
    return normalizeAssistantResponse(mockData);
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, CHAT_TIMEOUT_MS);

  const forwardAbort = () => timeoutController.abort();
  if (signal?.aborted) {
    clearTimeout(timer);
    throw new DOMException('Request aborted', 'AbortError');
  }
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const payload = {
      message,
      sessionId,
      history: history.slice(-MAX_CHAT_HISTORY_MESSAGES),
    };
    const data = await api.post('/api/chat', payload, { signal: timeoutController.signal });
    return normalizeAssistantResponse(data);
  } catch (error) {
    if (error?.name === 'AbortError' && timedOut && !signal?.aborted) {
      throw new ApiError(504, 'Trợ lý AI phản hồi quá thời gian. Vui lòng thử lại.', { code: 'CHAT_TIMEOUT' });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
