import { api, ApiError, assertSession, BASE_URL, refreshSession } from '../../api/client';
import { tokens } from '../../api/tokenStore';
import { getMockAssistantResponse } from './mockAssistant';
import { AssistantOrderError, placeAssistantOrder } from './assistantOrder';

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

const INTERNAL_CATALOG_NOTICE_RE =
  /^(?:Đã tra cứu Backend:[^\n]*|Một số dữ liệu đã được tra cứu từ Backend,[^\n]*|Chưa thể truy cập catalog để kiểm tra\.[^\n]*)(?:\r?\n)+/;

export function stripInternalCatalogNotice(rawAnswer) {
  if (typeof rawAnswer !== 'string') return '';
  return rawAnswer.replace(INTERNAL_CATALOG_NOTICE_RE, '').trimStart();
}

const QUICK_REPLY_SUFFIX_RE =
  /(?:^|(?<=[.?!…])\s+)(?:[-*]\s*)?(?:\*\*)?(?:gợi ý chọn nhanh|lựa chọn nhanh)(?:\*\*)?\s*:\s*(.+)$|(?:^|\s+)\[\[?\s*QUICK_REPLIES\s*:\s*(.+?)\s*\]?\]$/i;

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
  const cleanedAnswer = stripInternalCatalogNotice(data.answer);
  const extracted = extractQuickRepliesFromAnswer(cleanedAnswer || data.answer);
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

export async function executePendingAction(
  action,
  { useMock = isMockAssistantEnabled(), selectOnlyThisItem = false, auto = false } = {},
) {
  if (!action) throw new ApiError(400, 'Hành động không hợp lệ.');
  if (action.actionType === 'PLACE_ORDER') {
    if (!useMock && action.payload?.items?.length > 0) {
      try {
        return await placeAssistantOrder(action.payload, { auto });
      } catch (error) {
        // Missing address/method: let the customer finish on the checkout page (not for auto mode).
        if (!(error instanceof AssistantOrderError && error.fallbackToCheckout) || auto) throw error;
      }
    }
    return { navigateTo: '/checkout', state: action.payload };
  }
  if (useMock) {
    return { ok: true, mocked: true };
  }
  if (action.actionType === 'ADD_TO_CART') {
    if (selectOnlyThisItem) {
      await api.put('/api/me/cart/selection', { selected: false });
    }
    const cart = await api.post('/api/me/cart/items', action.payload);
    if (selectOnlyThisItem && Array.isArray(cart?.items)) {
      const targetVariantId = String(
        action.payload?.productVariantId ?? action.payload?.product_variant_id ?? '',
      );
      const matched = cart.items.find(
        (item) => String(item?.productVariantId ?? item?.variantId ?? '') === targetVariantId,
      );
      if (matched?.id && matched.selected === false) {
        await api.put(`/api/me/cart/items/${encodeURIComponent(matched.id)}/selection`, {
          selected: true,
        });
      }
    }
    return cart;
  }
  if (action.actionType === 'APPLY_VOUCHER') {
    return api.put('/api/me/cart/voucher', action.payload);
  }
  throw new ApiError(400, 'Loại hành động không được hỗ trợ.');
}

export async function consumeAssistantSseStream(stream, { onDelta } = {}) {
  if (!stream || typeof stream.getReader !== 'function') {
    throw new ApiError(502, 'Luồng phản hồi từ trợ lý AI không hợp lệ.', { code: 'CONTRACT_MISMATCH' });
  }
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';
  let finalPayload = null;

  function processFrame(rawBlock) {
    const block = rawBlock.trim();
    if (!block) return;
    let eventName = 'message';
    const dataLines = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    if (rawData === '[DONE]') return;
    let parsed;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      throw new ApiError(502, 'Phản hồi luồng từ trợ lý AI không hợp lệ.', { code: 'CONTRACT_MISMATCH' });
    }
    if (eventName === 'delta' && typeof parsed?.delta === 'string') {
      accumulated += parsed.delta;
      if (typeof onDelta === 'function') {
        const cleaned = stripInternalCatalogNotice(accumulated);
        onDelta(extractQuickRepliesFromAnswer(cleaned).answer);
      }
    } else if (eventName === 'done') {
      finalPayload = parsed;
    } else if (eventName === 'error') {
      throw new ApiError(503, parsed?.detail || 'Không thể kết nối trợ lý AI. Vui lòng thử lại.', parsed);
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() ?? '';
      for (const frame of parts) {
        processFrame(frame);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      processFrame(buffer);
    }
  } finally {
    reader.releaseLock?.();
  }

  if (finalPayload) {
    return normalizeAssistantResponse({
      ...finalPayload,
      sessionId: finalPayload.sessionId ?? finalPayload.session_id ?? null,
      catalogVerified: finalPayload.catalogVerified ?? finalPayload.catalog_verified ?? false,
      recommendedProductIds:
        finalPayload.recommendedProductIds ?? finalPayload.recommended_product_ids ?? [],
    });
  }
  if (accumulated.trim()) {
    return normalizeAssistantResponse({ answer: accumulated, catalogVerified: false });
  }
  throw new ApiError(502, 'Phản hồi từ trợ lý AI không hợp lệ.', { code: 'CONTRACT_MISMATCH' });
}

async function fetchChatWithOptionalStream(payload, { signal, onDelta }) {
  const base =
    BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8080');
  const url = new URL('/api/chat', base);
  const generation = tokens.getGeneration();

  async function doFetch() {
    const token = tokens.getAccess();
    try {
      return await fetch(url, {
        method: 'POST',
        signal,
        credentials: 'omit',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new ApiError(0, 'Network error. Please check your connection.', null);
    }
  }

  let res = await doFetch();
  assertSession(generation);
  if (res.status === 401 && tokens.hasSession()) {
    await refreshSession();
    assertSession(generation);
    res = await doFetch();
  }
  const contentType = res.headers.get('content-type') || '';
  if (res.ok && contentType.includes('text/event-stream') && res.body) {
    return consumeAssistantSseStream(res.body, { onDelta });
  }
  const data = await res.json().catch(() => null);
  assertSession(generation);
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? data?.message ?? res.statusText, data);
  }
  return normalizeAssistantResponse(data);
}

export async function sendAssistantMessage(
  { message, sessionId = null, history = [], images = [] },
  { signal, attempt = 0, useMock = isMockAssistantEnabled(), onDelta } = {},
) {
  if (useMock) {
    const mockData = await getMockAssistantResponse(message, { signal, attempt, sessionId });
    const normalized = normalizeAssistantResponse(mockData);
    if (typeof onDelta === 'function') onDelta(normalized.answer);
    return normalized;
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
      ...(Array.isArray(images) && images.length > 0 ? { images: images.slice(0, 2) } : {}),
    };
    if (typeof onDelta === 'function' && typeof fetch === 'function') {
      return await fetchChatWithOptionalStream(payload, {
        signal: timeoutController.signal,
        onDelta,
      });
    }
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
