import { api, ApiError } from '../../api/client';
import { getMockAssistantResponse } from './mockAssistant';

export const MAX_CHAT_MESSAGE_LENGTH = 4000;
export const MAX_CHAT_HISTORY_MESSAGES = 20;
export const MAX_PRODUCT_CARDS = 3;
export const MAX_PENDING_ACTIONS = 3;
export const MAX_QUICK_REPLIES = 4;
export const MAX_QUICK_REPLY_CHARS = 80;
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

const QUICK_REPLY_SUFFIX_RE =
  /(?:^|(?<=[.?!…])\s+)(?:[-*]\s*)?(?:\*\*)?(?:gợi ý chọn nhanh|lựa chọn nhanh)(?:\*\*)?\s*:\s*(.+)$|(?:^|\s+)\[\[?\s*QUICK_REPLIES\s*:\s*(.+?)\s*\]?\]$/i;

const INTERNAL_GROUNDING_NOTICES = [
  'Đã tra cứu Backend: chỉ các trường và kết quả tra cứu được trả về là bằng chứng catalog. Nhận xét tư vấn không phải xác nhận tồn kho, bảo hành hoặc giá trong tương lai.',
  'Một số dữ liệu đã được tra cứu từ Backend, nhưng chưa xác minh đầy đủ các tra cứu. Chỉ sử dụng các trường trong kết quả Backend thành công; không suy đoán dữ liệu thiếu.',
  'Chưa thể truy cập catalog để kiểm tra. Đây là tư vấn chung chưa được xác minh, không phải thông tin đã xác nhận về sản phẩm, giá hoặc tồn kho.',
];

export function stripInternalGroundingNotice(rawAnswer) {
  if (typeof rawAnswer !== 'string') return '';
  let text = rawAnswer.trimStart();
  for (const notice of INTERNAL_GROUNDING_NOTICES) {
    if (text.startsWith(notice)) {
      const rest = text.slice(notice.length).trimStart();
      if (rest) return rest;
    }
  }
  return rawAnswer;
}

function parseQuickReplyItems(items) {
  const options = [];
  const seen = new Set();
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    let cleaned = raw.trim().replace(/^\[+|\]+$/g, '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (cleaned.startsWith('**') && cleaned.endsWith('**') && cleaned.length > 4) {
      cleaned = cleaned.slice(2, -2).trim();
    }
    if (!cleaned || cleaned.length > MAX_QUICK_REPLY_CHARS) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      options.push(cleaned);
    }
    if (options.length >= MAX_QUICK_REPLIES) break;
  }
  return options;
}

export function extractQuickRepliesFromAnswer(rawAnswer) {
  if (typeof rawAnswer !== 'string') return { answer: '', quickReplies: [] };
  const lines = rawAnswer.split(/\r?\n/);
  let lastIdx = lines.length - 1;
  while (lastIdx >= 0 && !lines[lastIdx].trim()) lastIdx -= 1;
  if (lastIdx < 0) return { answer: rawAnswer, quickReplies: [] };

  const lastLine = lines[lastIdx].trimEnd();
  const match = lastLine.match(QUICK_REPLY_SUFFIX_RE);
  if (!match || match.index === undefined) return { answer: rawAnswer, quickReplies: [] };

  const payload = match[1] || match[2] || '';
  const quickReplies = parseQuickReplyItems(payload.split('|'));
  if (quickReplies.length === 0) return { answer: rawAnswer, quickReplies: [] };

  const prefixOnLastLine = lastLine.slice(0, match.index).trimEnd();
  const keptLines = prefixOnLastLine
    ? [...lines.slice(0, lastIdx), prefixOnLastLine]
    : lines.slice(0, lastIdx);
  const stripped = keptLines.join('\n').trimEnd();
  return {
    answer: stripped || rawAnswer,
    quickReplies,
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
  const cleanedAnswer = stripInternalGroundingNotice(data.answer);
  const extracted = extractQuickRepliesFromAnswer(cleanedAnswer);
  const rawQuickReplies = data.quickReplies ?? data.quick_replies;
  const explicitQuickReplies = Array.isArray(rawQuickReplies)
    ? parseQuickReplyItems(rawQuickReplies)
    : [];
  const quickReplies =
    explicitQuickReplies.length > 0 ? explicitQuickReplies : extracted.quickReplies;
  return {
    requestId: data.requestId ?? null,
    sessionId: data.sessionId ?? null,
    answer: extracted.answer,
    catalogVerified: Boolean(data.catalogVerified),
    recommendedProductIds,
    products,
    pendingActions,
    quickReplies,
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
