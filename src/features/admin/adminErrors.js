import {
  exactJsonNumber,
  isExactJsonNumber,
  isExactNumericProperty,
} from '../../api/client.js';

const VI_NUMBER = new Intl.NumberFormat('vi-VN');

export const formatInteger = (value) => {
  const raw = isExactJsonNumber(value) ? value.raw : value;
  if (raw === null || raw === undefined || raw === '') return '0';
  if (typeof raw === 'bigint') return VI_NUMBER.format(raw);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^-?[0-9]+$/.test(trimmed)) {
      return VI_NUMBER.format(BigInt(trimmed));
    }
  }
  const num = Number(raw);
  return VI_NUMBER.format(Number.isFinite(num) ? num : 0);
};

export const money = (value) => {
  const raw = isExactJsonNumber(value) ? value.raw : value;
  if (raw === null || raw === undefined || raw === '') return '0₫';
  if (typeof raw === 'bigint') return `${VI_NUMBER.format(raw)}₫`;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^-?[0-9]+$/.test(trimmed)) {
      return `${VI_NUMBER.format(BigInt(trimmed))}₫`;
    }
    if (/^-?[0-9]+\.[0-9]+$/.test(trimmed)) {
      const negative = trimmed.startsWith('-');
      const unsigned = negative ? trimmed.slice(1) : trimmed;
      const [intPart, fracRaw] = unsigned.split('.');
      const fracPart = fracRaw.replace(/0+$/, '');
      const intFormatted = `${negative ? '-' : ''}${VI_NUMBER.format(BigInt(intPart))}`;
      return fracPart ? `${intFormatted},${fracPart}₫` : `${intFormatted}₫`;
    }
  }
  const num = Number(raw);
  return `${VI_NUMBER.format(Number.isFinite(num) ? num : 0)}₫`;
};

export const PRODUCT_STATUS_LABELS = {
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đang bán',
  UNPUBLISHED: 'Tạm ẩn',
  ARCHIVED: 'Đã lưu trữ',
};

export const PRODUCT_STATUS_TONES = {
  PUBLISHED: 'success',
  DRAFT: 'warning',
  UNPUBLISHED: 'neutral',
  ARCHIVED: 'neutral',
};

export const STOCK_STATUS_LABELS = {
  IN_STOCK: 'Còn hàng',
  OUT_OF_STOCK: 'Hết hàng',
  UNAVAILABLE: 'Chưa có tồn kho',
};

export const ORDER_STATUS_LABELS = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  SHIPPING: 'Đang giao',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  FAILED: 'Thất bại',
};

export const ORDER_STATUS_TONES = {
  PENDING: 'warning',
  CONFIRMED: 'brand',
  SHIPPING: 'brand',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  FAILED: 'neutral',
};

export const ACCOUNT_STATUS_LABELS = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Chưa kích hoạt',
  SUSPENDED: 'Tạm khóa',
  BANNED: 'Đã cấm',
};

export const ACCOUNT_STATUS_TONES = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  SUSPENDED: 'warning',
  BANNED: 'neutral',
};

export const VOUCHER_STATUS_LABELS = {
  ACTIVE: 'Đang hoạt động',
  SCHEDULED: 'Lên lịch',
  DISABLED: 'Tạm tắt',
  EXPIRED: 'Hết hạn',
  EXHAUSTED: 'Đã hết lượt',
};

export const VOUCHER_STATUS_TONES = {
  ACTIVE: 'success',
  SCHEDULED: 'brand',
  DISABLED: 'neutral',
  EXPIRED: 'neutral',
  EXHAUSTED: 'warning',
};

export const VOUCHER_DISCOUNT_TYPE_LABELS = {
  PERCENTAGE: 'Phần trăm (%)',
  FIXED_AMOUNT: 'Số tiền cố định (VND)',
};

export const PAYMENT_STATUS_LABELS = {
  UNPAID: 'Chưa thanh toán',
  PAID: 'Đã thanh toán',
  VOID: 'Đã vô hiệu',
  REFUNDED: 'Đã hoàn tiền',
};

export const PAYMENT_STATUS_TONES = {
  UNPAID: 'warning',
  PAID: 'success',
  VOID: 'neutral',
  REFUNDED: 'brand',
};

export const PAYMENT_METHOD_LABELS = {
  COD: 'Thanh toán khi nhận hàng (COD)',
  VNPAY: 'VNPay',
};

export const CANCELLATION_STATE_LABELS = {
  REQUESTED: 'Chờ duyệt',
  REFUNDED: 'Đã duyệt & hoàn điểm',
  REJECTED: 'Đã từ chối',
};

export const CANCELLATION_STATE_TONES = {
  REQUESTED: 'warning',
  REFUNDED: 'success',
  REJECTED: 'neutral',
};

export const POINT_ENTRY_TYPE_LABELS = {
  ORDER_SPEND: 'Chi tiêu đơn hàng',
  HOLD_RELEASE: 'Hoàn giữ chỗ điểm',
  PAYMENT_CREDIT: 'Bồi hoàn thanh toán',
  ORDER_REFUND: 'Hoàn điểm hủy đơn',
  CASH_OUT: 'Rút tiền mặt tại cửa hàng',
};

export const POINT_ENTRY_TYPE_TONES = {
  ORDER_SPEND: 'neutral',
  HOLD_RELEASE: 'brand',
  PAYMENT_CREDIT: 'success',
  ORDER_REFUND: 'success',
  CASH_OUT: 'warning',
};

const CODE_MESSAGES = {
  CATALOG_STALE_VERSION: 'Dữ liệu đã thay đổi trên máy chủ. Tải lại phiên bản mới nhất trước khi lưu.',
  CATALOG_INVALID_TRANSITION: 'Không thể chuyển trạng thái sản phẩm từ trạng thái hiện tại.',
  CATALOG_DEPENDENCY_CONFLICT: 'Không thể xóa vì vẫn còn sản phẩm, danh mục con hoặc voucher liên kết.',
  CATALOG_NAME_CONFLICT: 'Tên đã tồn tại trong phạm vi này.',
  CATALOG_SKU_CONFLICT: 'Mã SKU đã tồn tại.',
  CATALOG_OPTION_CONFLICT: 'Tổ hợp thuộc tính biến thể bị trùng hoặc thiếu khi sản phẩm có nhiều biến thể.',
  CATALOG_GALLERY_CONFLICT: 'Thao tác thư viện ảnh xung đột với trạng thái hiện tại.',
  CATALOG_PUBLICATION_INVALID: 'Sản phẩm chưa đủ điều kiện đăng bán.',
  CATALOG_VALIDATION_FAILED: 'Dữ liệu không hợp lệ theo quy tắc nghiệp vụ.',
  CATALOG_CONCURRENT_CONFLICT: 'Dữ liệu đang được cập nhật đồng thời. Vui lòng tải lại và thử lại.',
  CATALOG_RESOURCE_NOT_FOUND: 'Không tìm thấy bản ghi yêu cầu.',
  CATALOG_INVALID_REQUEST: 'Yêu cầu danh mục không hợp lệ.',
  INVENTORY_ARCHIVED: 'Không thể điều chỉnh tồn kho cho sản phẩm đã lưu trữ.',
  INVENTORY_BALANCE_UNAVAILABLE: 'Biến thể chưa có bản ghi tồn kho khả dụng.',
  INVENTORY_RESERVATION_FLOOR: 'Số lượng điều chỉnh làm tồn kho xuống thấp hơn lượng đang giữ chỗ.',
  INVENTORY_OPERATION_CONFLICT: 'Mã thao tác (operationId) đã được dùng với dữ liệu khác.',
  INVENTORY_CONCURRENT_CONFLICT: 'Xung đột cập nhật tồn kho đồng thời. Vui lòng thử lại.',
  INVENTORY_CONFLICT: 'Xung đột trạng thái tồn kho. Vui lòng tải lại và thử lại.',
  INVENTORY_INVALID_QUANTITY: 'Số lượng phải là số nguyên khác 0 hợp lệ.',
  INVENTORY_INVALID_REASON: 'Lý do điều chỉnh không hợp lệ hoặc vượt quá 500 ký tự.',
  INVENTORY_INVALID_REQUEST: 'Yêu cầu tồn kho không hợp lệ.',
  INVENTORY_NOT_FOUND: 'Không tìm thấy biến thể tồn kho yêu cầu.',
  INVENTORY_UNSUPPORTED_MEDIA_TYPE: 'Yêu cầu tồn kho phải gửi ở định dạng application/json.',
  INVALID_ORDER_REQUEST: 'Tham số hoặc dữ liệu đơn hàng không hợp lệ.',
  ORDER_CONFLICT: 'Không thể chuyển trạng thái đơn hàng từ trạng thái hiện tại.',
  ORDER_NOT_FOUND: 'Không tìm thấy đơn hàng yêu cầu.',
  ADMIN_VOUCHER_ERROR: 'Thao tác voucher không hợp lệ hoặc xung đột với trạng thái hiện tại.',
  STORE_SETTINGS_STALE: 'Cấu hình cửa hàng đã được quản trị viên khác cập nhật. Tải lại phiên bản mới nhất trước khi lưu.',
  STORE_SETTINGS_INVALID: 'Dữ liệu cấu hình cửa hàng không hợp lệ.',
  STORE_SETTINGS_REFERENCE_INVALID: 'Sản phẩm nổi bật chưa đăng bán, ảnh banner chưa hợp lệ hoặc phương thức thanh toán không tồn tại.',
  STORE_SETTINGS_MEDIA_TYPE: 'Yêu cầu cập nhật cấu hình phải gửi ở định dạng application/json.',
  INSUFFICIENT_POINTS: 'Số dư điểm của khách hàng không đủ để thực hiện giao dịch.',
  POINTS_INVALID: 'Dữ liệu giao dịch điểm không hợp lệ.',
  IDEMPOTENCY_KEY_CONFLICT: 'Khóa idempotency đã được sử dụng với nội dung yêu cầu khác.',
  INVALID_SALES_REQUEST: 'Tham số truy vấn thống kê doanh số không hợp lệ.',
};

/**
 * Format an ApiError or generic Error into a safe Vietnamese message and optional detail lines.
 */
export function formatAdminError(err) {
  if (!err) return { message: 'Đã xảy ra lỗi không xác định.', details: [], isStale: false };
  const code = err.code || err.data?.code;
  const details = [];

  if (Array.isArray(err.violations) && err.violations.length > 0) {
    err.violations.forEach((v) => {
      details.push([v.path, v.message || v.code].filter(Boolean).join(': '));
    });
  } else if (Array.isArray(err.data?.violations) && err.data.violations.length > 0) {
    err.data.violations.forEach((v) => {
      details.push([v.path, v.message || v.code].filter(Boolean).join(': '));
    });
  }

  if (err.fieldErrors && typeof err.fieldErrors === 'object') {
    Object.entries(err.fieldErrors).forEach(([field, msgs]) => {
      if (Array.isArray(msgs)) {
        msgs.forEach((m) => details.push(`${field}: ${m}`));
      }
    });
  }

  if (code === 'INVENTORY_RESERVATION_FLOOR' && err.data) {
    const { onHand, reserved, available } = err.data;
    if (onHand !== undefined || reserved !== undefined) {
      details.push(`Hiện có: ${onHand ?? '—'} · Đã giữ chỗ: ${reserved ?? '—'} · Khả dụng: ${available ?? '—'}`);
    }
  }

  if (code === 'CATALOG_STALE_VERSION' && err.data) {
    if (err.data.expectedVersion !== undefined || err.data.currentVersion !== undefined) {
      details.push(`Phiên bản gửi lên: ${err.data.expectedVersion ?? '—'} · Phiên bản hiện tại: ${err.data.currentVersion ?? '—'}`);
    }
    if (err.data.expectedTaxonomyVersion !== undefined || err.data.currentTaxonomyVersion !== undefined) {
      details.push(`Phiên bản phân loại gửi lên: ${err.data.expectedTaxonomyVersion ?? '—'} · Hiện tại: ${err.data.currentTaxonomyVersion ?? '—'}`);
    }
  }

  let baseMessage =
    (code && CODE_MESSAGES[code]) ||
    (err.status === 401 && 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.') ||
    (err.status === 403 && 'Tài khoản hiện tại không có quyền quản trị viên (ROLE_ADMIN).') ||
    (err.status === 503 && 'Dịch vụ lưu trữ hoặc hệ thống tạm thời gián đoạn.') ||
    err.message ||
    'Yêu cầu thất bại.';

  if (code === 'ADMIN_VOUCHER_ERROR') {
    const rawDetail = String(err.data?.detail || err.message || '').trim();
    const lower = rawDetail.toLowerCase();
    if (err.status === 404 || lower.includes('not found')) {
      baseMessage = 'Không tìm thấy voucher yêu cầu.';
    } else if (lower.includes('already exists')) {
      baseMessage = 'Mã voucher đã tồn tại.';
    } else if (lower.includes('already has a voucher grant')) {
      baseMessage = 'Khách hàng này đã được cấp voucher này trước đó.';
    } else if (lower.includes('usage limit reached')) {
      baseMessage = 'Voucher đã đạt giới hạn lượt sử dụng.';
    } else if (lower.includes('only title') && lower.includes('after issuance or redemption')) {
      baseMessage = lower.includes('claimablebycode')
        ? 'Voucher đã phát hành hoặc sử dụng — chỉ được chỉnh sửa tiêu đề, mô tả và quyền nhập mã.'
        : 'Voucher đã phát hành hoặc sử dụng — chỉ được chỉnh sửa tiêu đề và mô tả.';
    } else if (lower.includes('expired or exhausted')) {
      baseMessage = 'Không thể kích hoạt lại voucher đã hết hạn hoặc đã hết lượt.';
    } else if (lower.includes('unavailable for issuance')) {
      baseMessage = 'Voucher hiện không ở trạng thái đang hoạt động để cấp phát.';
    } else if (rawDetail && rawDetail !== 'Conflict' && rawDetail !== 'Bad Request') {
      details.push(rawDetail);
    }
  } else if (
    (code === 'CATALOG_VALIDATION_FAILED' || code === 'CATALOG_INVALID_TRANSITION') &&
    details.length === 0
  ) {
    const rawDetail = String(err.data?.detail || err.message || '').trim();
    if (rawDetail && rawDetail !== 'Conflict' && rawDetail !== 'Unprocessable Entity' && rawDetail !== 'Invalid') {
      details.push(rawDetail);
    }
  }

  return {
    message: baseMessage,
    code,
    details,
    isStale:
      code === 'CATALOG_STALE_VERSION' ||
      code === 'CATALOG_CONCURRENT_CONFLICT' ||
      code === 'STORE_SETTINGS_STALE',
  };
}

export function canonicalJson(value) {
  if (isExactJsonNumber(value)) return `num:${value.raw}`;
  if (typeof value === 'number') return `num:${String(value)}`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys
    .filter((k) => value[k] !== undefined)
    .map((k) => {
      const encoded = isExactNumericProperty(value, k)
        ? `num:${String(value[k])}`
        : canonicalJson(value[k]);
      return `${JSON.stringify(k)}:${encoded}`;
    })
    .join(',')}}`;
}

export function normalizeNumericString(raw) {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'bigint') return raw.toString();
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (!/^-?(?:0|[0-9]+)(?:\.[0-9]+)?$/.test(trimmed)) return trimmed;
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intRaw, fracRaw = ''] = unsigned.split('.');
  const intClean = intRaw.replace(/^0+/, '') || '0';
  const fracClean = fracRaw.replace(/0+$/, '');
  if (intClean === '0' && !fracClean) return '0';
  return `${negative ? '-' : ''}${intClean}${fracClean ? `.${fracClean}` : ''}`;
}

export function reconcileThreeWay(base, local, server, fields) {
  const autoMerged = [];
  const keptLocal = [];
  const converged = [];
  const conflicts = [];

  for (const field of fields) {
    const eq = field.equals || Object.is;
    const b = base?.[field.key];
    const l = local?.[field.key];
    const s = server?.[field.key];
    const localChanged = !eq(l, b);
    const serverChanged = !eq(s, b);
    if (!localChanged && serverChanged) {
      autoMerged.push({ key: field.key, label: field.label, from: b, to: s });
    } else if (localChanged && !serverChanged) {
      keptLocal.push({ key: field.key, label: field.label, value: l });
    } else if (localChanged && serverChanged) {
      if (eq(l, s)) {
        converged.push({ key: field.key, label: field.label, value: s });
      } else {
        conflicts.push({ key: field.key, label: field.label, base: b, local: l, server: s });
      }
    }
  }

  return {
    autoMerged,
    keptLocal,
    converged,
    conflicts,
    hasConflicts: conflicts.length > 0,
  };
}

export function applyThreeWayMerge(base, local, server, fields, choices = {}) {
  const merged = {};
  for (const field of fields) {
    const eq = field.equals || Object.is;
    const b = base?.[field.key];
    const l = local?.[field.key];
    const s = server?.[field.key];
    const localChanged = !eq(l, b);
    const serverChanged = !eq(s, b);
    if (localChanged && serverChanged && !eq(l, s)) {
      const choice = choices[field.key];
      if (choice !== 'local' && choice !== 'server') {
        throw new Error(`Missing conflict resolution choice for field: ${field.key}`);
      }
      merged[field.key] = choice === 'server' ? s : l;
    } else if (localChanged) {
      merged[field.key] = l;
    } else {
      merged[field.key] = s;
    }
  }
  return merged;
}

export function makeConflictChoiceToken(revisionKey, conflict) {
  return `${String(revisionKey ?? '')}|${conflict.key}|${canonicalJson(conflict.local)}|${canonicalJson(conflict.server)}`;
}

export function getBoundConflictChoice(choices, revisionKey, conflict) {
  const entry = choices?.[conflict.key];
  if (!entry || typeof entry !== 'object') return null;
  if (entry.token !== makeConflictChoiceToken(revisionKey, conflict)) return null;
  return entry.side === 'local' || entry.side === 'server' ? entry.side : null;
}

export function setBoundConflictChoice(choices, revisionKey, conflict, side) {
  if (side !== 'local' && side !== 'server') return choices || {};
  return {
    ...(choices || {}),
    [conflict.key]: {
      side,
      token: makeConflictChoiceToken(revisionKey, conflict),
    },
  };
}

export function resolveBoundConflictChoices(choices, revisionKey, conflicts) {
  const resolved = {};
  let allValid = true;
  for (const conflict of conflicts || []) {
    const side = getBoundConflictChoice(choices, revisionKey, conflict);
    if (!side) {
      allValid = false;
    } else {
      resolved[conflict.key] = side;
    }
  }
  return { allValid, choices: resolved };
}

export function computeVariantReconciliation({
  draft,
  latestServerVariant,
  revisionKey,
  conflictChoices,
  mergeFields,
}) {
  if (!draft?.original || !latestServerVariant) return null;
  const baseSnap = {
    sku: draft.original.sku || '',
    amount: String(draft.original.sellingPrice?.amount ?? ''),
    options: draft.original.options || {},
    technicalSpecifications:
      draft.original.technicalSpecifications || { schema_version: 1, values: {} },
  };
  const serverSnap = {
    sku: latestServerVariant.sku || '',
    amount: String(latestServerVariant.sellingPrice?.amount ?? ''),
    options: latestServerVariant.options || {},
    technicalSpecifications:
      latestServerVariant.technicalSpecifications || { schema_version: 1, values: {} },
  };

  const optCheck = rowsToOptionsMap(draft.optionRows || []);
  const specCheck = rowsToSpecDocument(draft.specRows || []);
  const localOptionsInvalid = !optCheck.valid;
  const localSpecsInvalid = !specCheck.valid;
  const localRowsInvalid = localOptionsInvalid || localSpecsInvalid;

  const localSnap = {
    sku: draft.sku,
    amount: draft.amount,
    options: optCheck.valid ? optCheck.options : null,
    technicalSpecifications: specCheck.valid ? specCheck.document : null,
  };

  const activeFields = (mergeFields || []).filter((f) => {
    if (f.key === 'options' && localOptionsInvalid) return false;
    if (f.key === 'technicalSpecifications' && localSpecsInvalid) return false;
    return true;
  });

  const recon = reconcileThreeWay(baseSnap, localSnap, serverSnap, activeFields);
  const bound = resolveBoundConflictChoices(conflictChoices, revisionKey, recon.conflicts);

  return {
    recon,
    baseSnap,
    localSnap,
    serverSnap,
    optCheck,
    specCheck,
    localOptionsInvalid,
    localSpecsInvalid,
    localRowsInvalid,
    bound,
    canApply: !localRowsInvalid && bound.allValid,
  };
}

export function computeTaxonomyReconciliation({
  pendingConflict,
  currentDraft,
  isCategory,
  conflictChoices,
  mergeFields,
  liveItems,
  liveTaxonomyVersion,
}) {
  if (!pendingConflict) return null;
  const fields = mergeFields || pendingConflict.mergeFields || [];
  const draftMatchesTarget = Boolean(
    currentDraft &&
      (currentDraft.id || '') === (pendingConflict.targetId || '') &&
      (currentDraft.version ?? '0') === (pendingConflict.targetVersion ?? '0'),
  );
  const liveLocalSnap = draftMatchesTarget
    ? isCategory
      ? { name: currentDraft.name, parentCategoryId: currentDraft.parentCategoryId || '' }
      : { name: currentDraft.name }
    : pendingConflict.localSnap;

  const taxonomyVersion =
    liveTaxonomyVersion !== undefined ? liveTaxonomyVersion : (pendingConflict.taxonomyVersion ?? '');

  let latest = pendingConflict.latest;
  let serverSnap = pendingConflict.serverSnap;

  if (Array.isArray(liveItems)) {
    const liveItem = liveItems.find((item) => item.id === pendingConflict.targetId);
    if (!liveItem) {
      return {
        liveLocalSnap,
        latest: null,
        serverSnap: null,
        taxonomyVersion,
        missingOnServer: true,
        recon: null,
        revisionKey: `${pendingConflict.targetId}:missing:${taxonomyVersion}`,
        bound: { allValid: false, choices: {} },
        draftMatchesTarget,
        canApply: false,
      };
    }
    latest = liveItem;
    serverSnap = isCategory
      ? { name: liveItem.name, parentCategoryId: liveItem.parentCategoryId || '' }
      : { name: liveItem.name };
  }

  const recon = reconcileThreeWay(
    pendingConflict.baseSnap,
    liveLocalSnap,
    serverSnap,
    fields,
  );
  const revisionKey = `${pendingConflict.targetId}:${latest?.version ?? ''}:${taxonomyVersion}`;
  const bound = resolveBoundConflictChoices(conflictChoices, revisionKey, recon.conflicts);

  return {
    liveLocalSnap,
    latest,
    serverSnap,
    taxonomyVersion,
    missingOnServer: false,
    recon,
    revisionKey,
    bound,
    draftMatchesTarget,
    canApply: draftMatchesTarget && bound.allValid,
  };
}

const SPEC_JSON_NUMBER_RE = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

function toSpecJsonNumber(rawValue) {
  const clean = String(rawValue ?? '').trim();
  if (!SPEC_JSON_NUMBER_RE.test(clean)) return null;
  if (/^-?(?:0|[1-9][0-9]*)$/.test(clean)) {
    const big = BigInt(clean);
    if (big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(clean);
    }
    return exactJsonNumber(clean);
  }
  const match = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE]([+-]?[0-9]+))?$/.exec(clean);
  const exp = match?.[1] ? Number(match[1]) : 0;
  const unsignedMantissa = clean.replace(/^-/, '').split(/[eE]/)[0].replace('.', '');
  const sigDigits = unsignedMantissa.replace(/^0+/, '').replace(/0+$/, '').length;
  const num = Number(clean);
  if (
    !Number.isFinite(num) ||
    (num === 0 && sigDigits > 0) ||
    sigDigits > 15 ||
    (match?.[1] && Math.abs(exp) > 15)
  ) {
    return exactJsonNumber(clean);
  }
  return num;
}

/**
 * Convert technicalSpecifications document ({ schema_version: 1, values }) into editable rows.
 */
export function specDocumentToRows(doc) {
  const values = doc?.values && typeof doc.values === 'object' ? doc.values : {};
  return Object.entries(values).map(([key, raw]) => {
    if (typeof raw === 'boolean') {
      return { id: crypto.randomUUID(), key, type: 'boolean', value: String(raw), unit: '' };
    }
    if (typeof raw === 'number' || isExactNumericProperty(values, key) || isExactJsonNumber(raw)) {
      return {
        id: crypto.randomUUID(),
        key,
        type: 'number',
        value: isExactJsonNumber(raw) ? raw.raw : String(raw),
        unit: '',
      };
    }
    if (
      raw &&
      typeof raw === 'object' &&
      'value' in raw &&
      'unit' in raw &&
      (typeof raw.value === 'number' ||
        isExactNumericProperty(raw, 'value') ||
        isExactJsonNumber(raw.value))
    ) {
      return {
        id: crypto.randomUUID(),
        key,
        type: 'quantity',
        value: isExactJsonNumber(raw.value) ? raw.value.raw : String(raw.value),
        unit: String(raw.unit),
      };
    }
    return { id: crypto.randomUUID(), key, type: 'string', value: String(raw ?? ''), unit: '' };
  });
}

/**
 * Validate and convert editable rows back to { schema_version: 1, values }.
 */
export function rowsToSpecDocument(rows) {
  const values = {};
  const rowErrors = {};
  const seen = new Set();

  for (const row of rows) {
    const key = row.key.trim();
    const rowErr = {};
    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      rowErr.key = 'Khóa phải là chữ thường, bắt đầu bằng a-z và chỉ gồm a-z, 0-9, _ (vd: ram_gb).';
    } else if (seen.has(key)) {
      rowErr.key = 'Khóa thông số bị trùng.';
    }
    seen.add(key);

    if (row.type === 'boolean') {
      if (!['true', 'false'].includes(row.value)) rowErr.value = 'Chọn true hoặc false.';
      else values[key] = row.value === 'true';
    } else if (row.type === 'number') {
      const parsed = toSpecJsonNumber(row.value);
      if (parsed === null) rowErr.value = 'Nhập số hợp lệ.';
      else values[key] = parsed;
    } else if (row.type === 'quantity') {
      const parsed = toSpecJsonNumber(row.value);
      const unit = row.unit.trim();
      if (parsed === null) rowErr.value = 'Nhập số hợp lệ.';
      if (!unit) rowErr.unit = 'Nhập đơn vị (vd: GB, inch).';
      if (!rowErr.value && !rowErr.unit) values[key] = { value: parsed, unit };
    } else {
      const text = row.value.trim();
      if (!text) rowErr.value = 'Nhập giá trị thông số.';
      else values[key] = text;
    }

    if (Object.keys(rowErr).length) rowErrors[row.id] = rowErr;
  }

  return {
    document: { schema_version: 1, values },
    rowErrors,
    valid: Object.keys(rowErrors).length === 0,
  };
}

export function optionsMapToRows(options) {
  if (!options || typeof options !== 'object') return [];
  return Object.entries(options).map(([key, value]) => ({
    id: crypto.randomUUID(),
    key,
    value: String(value ?? ''),
  }));
}

export function rowsToOptionsMap(rows) {
  const entries = [];
  const rowErrors = {};
  const seen = new Set();

  for (const row of rows) {
    const key = row.key.trim();
    const val = row.value.trim();
    const rowErr = {};
    if (!key) rowErr.key = 'Nhập tên thuộc tính (vd: color, storage).';
    else if (seen.has(key)) rowErr.key = 'Tên thuộc tính bị trùng.';
    seen.add(key);
    if (!val) rowErr.value = 'Nhập giá trị thuộc tính.';
    if (Object.keys(rowErr).length) rowErrors[row.id] = rowErr;
    else entries.push([key, val]);
  }

  return {
    options: Object.fromEntries(entries),
    rowErrors,
    valid: Object.keys(rowErrors).length === 0,
  };
}

export function formatDateTime(iso, { timeZone } = {}) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  if (timeZone) {
    try {
      return date.toLocaleString('vi-VN', { timeZone });
    } catch {
      return date.toLocaleString('vi-VN', { timeZone: 'UTC' });
    }
  }
  return date.toLocaleString('vi-VN');
}

function parseCalendarDate(yyyyMmDd) {
  if (typeof yyyyMmDd !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 9999) return null;
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  probe.setUTCHours(0, 0, 0, 0);
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

const MIN_SERVER_INSTANT_MS = Date.parse('0001-01-01T00:00:00.000Z');
const MAX_SERVER_INSTANT_EXCLUSIVE_MS = Date.parse('+010000-01-01T00:00:00.000Z');

function toBoundedIso(date) {
  const ms = date.getTime();
  if (!Number.isFinite(ms) || ms < MIN_SERVER_INSTANT_MS || ms >= MAX_SERVER_INSTANT_EXCLUSIVE_MS) {
    return null;
  }
  return date.toISOString();
}

export function dateInputToUtcStart(yyyyMmDd) {
  const parts = parseCalendarDate(yyyyMmDd);
  if (!parts) return null;
  const d = new Date(0);
  d.setFullYear(parts.year, parts.month - 1, parts.day);
  d.setHours(0, 0, 0, 0);
  return toBoundedIso(d);
}

export function dateInputToUtcEndExclusive(yyyyMmDd) {
  const parts = parseCalendarDate(yyyyMmDd);
  if (!parts) return null;
  const d = new Date(0);
  d.setFullYear(parts.year, parts.month - 1, parts.day + 1);
  d.setHours(0, 0, 0, 0);
  return toBoundedIso(d);
}

export function dateInputToUtcDayStart(yyyyMmDd) {
  const parts = parseCalendarDate(yyyyMmDd);
  if (!parts) return null;
  const d = new Date(0);
  d.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  d.setUTCHours(0, 0, 0, 0);
  return toBoundedIso(d);
}

export function dateInputToUtcDayEndExclusive(yyyyMmDd) {
  const parts = parseCalendarDate(yyyyMmDd);
  if (!parts) return null;
  const d = new Date(0);
  d.setUTCFullYear(parts.year, parts.month - 1, parts.day + 1);
  d.setUTCHours(0, 0, 0, 0);
  return toBoundedIso(d);
}

export function utcCalendarDaysBetween(fromYyyyMmDd, toYyyyMmDd) {
  const from = parseCalendarDate(fromYyyyMmDd);
  const to = parseCalendarDate(toYyyyMmDd);
  if (!from || !to) return null;
  const start = new Date(0);
  start.setUTCFullYear(from.year, from.month - 1, from.day);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(0);
  end.setUTCFullYear(to.year, to.month - 1, to.day);
  end.setUTCHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function localDatetimeInputToIso(value) {
  if (!value || !String(value).trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : toBoundedIso(date);
}

export function isoToLocalDatetimeInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const secs = date.getSeconds();
  return secs !== 0 ? `${base}:${pad(secs)}` : base;
}

export function getOrderAllowedActions(status, paymentMethod) {
  const isVnpay = typeof paymentMethod === 'string' && paymentMethod.trim().toUpperCase() === 'VNPAY';
  const canCancel = status === 'PENDING' || status === 'CONFIRMED';
  return {
    canConfirm: status === 'PENDING',
    canShip: status === 'CONFIRMED',
    canComplete: status === 'SHIPPING',
    canCancel,
    requiresCancellationReason: isVnpay && canCancel,
  };
}

export function canGrantVoucher(voucher) {
  return Boolean(voucher && voucher.status === 'ACTIVE');
}

export function canToggleVoucherStatus(voucher, nowMs = Date.now()) {
  if (!voucher?.definition) return false;
  if (voucher.definition.enabled) return true;
  if (voucher.status === 'EXPIRED' || voucher.status === 'EXHAUSTED') return false;
  if (voucher.remainingGlobalUsage === 0) return false;
  if (voucher.definition.validUntil) {
    const untilMs = Date.parse(voucher.definition.validUntil);
    if (Number.isFinite(untilMs) && untilMs <= nowMs) return false;
  }
  return true;
}

const MAX_JAVA_LONG = 9223372036854775807n;

export function isValidPositiveLongId(value) {
  if (value === undefined || value === null) return false;
  const trimmed = String(value).trim();
  if (!/^[1-9][0-9]{0,18}$/.test(trimmed)) return false;
  return BigInt(trimmed) <= MAX_JAVA_LONG;
}

export function isValidWholeVndAmount(value, { allowZero = false } = {}) {
  if (value === undefined || value === null) return false;
  const trimmed = String(value).trim();
  const re = allowZero ? /^(?:0|[1-9][0-9]{0,29})$/ : /^[1-9][0-9]{0,29}$/;
  return re.test(trimmed);
}

export function hasIsoControlChar(value) {
  for (const ch of String(value ?? '')) {
    const code = ch.codePointAt(0);
    if (
      (code >= 0x00 && code <= 0x1f) ||
      (code >= 0x7f && code <= 0x9f) ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return true;
    }
  }
  return false;
}

export function isValidUuid(value) {
  if (typeof value !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

function parseExactFormNumber(raw, { emptyAsZero = false, isDecimal = false } = {}) {
  const clean = String(raw ?? '').trim();
  if (!clean) return emptyAsZero ? 0 : null;
  if (/^-?(?:0|[1-9][0-9]*)$/.test(clean)) {
    const big = BigInt(clean);
    if (big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(clean);
    }
    return clean;
  }
  if (isDecimal && /^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(clean)) {
    const sigDigits = clean.replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length;
    const num = Number(clean);
    if (sigDigits <= 15 && Number.isFinite(num)) return num;
    return clean;
  }
  const num = Number(clean);
  return Number.isFinite(num) ? num : clean;
}

export function buildVoucherPatchPayload(initialForm, currentForm, isFrozen = false) {
  const initTitle = String(initialForm?.title ?? '').trim();
  const curTitle = String(currentForm?.title ?? '').trim();
  const initDesc = String(initialForm?.description ?? '').trim() || null;
  const curDesc = String(currentForm?.description ?? '').trim() || null;

  const patch = {};
  if (curTitle !== initTitle) patch.title = curTitle;
  if (curDesc !== initDesc) patch.description = curDesc;
  if (
    typeof initialForm?.claimableByCode === 'boolean' ||
    typeof currentForm?.claimableByCode === 'boolean'
  ) {
    const initClaimable = Boolean(initialForm?.claimableByCode);
    const curClaimable = Boolean(currentForm?.claimableByCode);
    if (curClaimable !== initClaimable) {
      patch.claimableByCode = curClaimable;
    }
  }

  if (isFrozen) {
    return Object.keys(patch).length > 0 ? patch : null;
  }

  const initCode = String(initialForm?.code ?? '').trim().toUpperCase();
  const curCode = String(currentForm?.code ?? '').trim().toUpperCase();
  if (curCode !== initCode) patch.code = curCode;

  const initType = initialForm?.discountType || 'PERCENTAGE';
  const curType = currentForm?.discountType || 'PERCENTAGE';
  if (curType !== initType) patch.discountType = curType;

  const initDiscountRaw = String(initialForm?.discountValue ?? '').trim();
  const curDiscountRaw = String(currentForm?.discountValue ?? '').trim();
  if (normalizeNumericString(curDiscountRaw) !== normalizeNumericString(initDiscountRaw)) {
    patch.discountValue = parseExactFormNumber(curDiscountRaw, {
      isDecimal: curType === 'PERCENTAGE',
    });
  }

  const initMinNorm = normalizeNumericString(String(initialForm?.minimumSubtotal ?? '').trim() || '0');
  const curMinNorm = normalizeNumericString(String(currentForm?.minimumSubtotal ?? '').trim() || '0');
  if (curMinNorm !== initMinNorm) {
    patch.minimumSubtotal = parseExactFormNumber(currentForm?.minimumSubtotal, { emptyAsZero: true });
  }

  if (curType === 'FIXED_AMOUNT') {
    const initHadMax = String(initialForm?.maximumDiscount ?? '').trim() !== '';
    if (curType !== initType || initHadMax) {
      patch.maximumDiscount = null;
    }
  } else {
    const initMaxRaw = String(initialForm?.maximumDiscount ?? '').trim();
    const curMaxRaw = String(currentForm?.maximumDiscount ?? '').trim();
    if (normalizeNumericString(curMaxRaw) !== normalizeNumericString(initMaxRaw)) {
      patch.maximumDiscount = parseExactFormNumber(curMaxRaw);
    }
  }

  const initFrom = String(initialForm?.validFrom ?? '').trim();
  const curFrom = String(currentForm?.validFrom ?? '').trim();
  if (curFrom !== initFrom) {
    patch.validFrom = localDatetimeInputToIso(curFrom);
  }

  const initUntil = String(initialForm?.validUntil ?? '').trim();
  const curUntil = String(currentForm?.validUntil ?? '').trim();
  if (curUntil !== initUntil) {
    patch.validUntil = localDatetimeInputToIso(curUntil);
  }

  const initGlobalRaw = String(initialForm?.globalUsageLimit ?? '').trim();
  const curGlobalRaw = String(currentForm?.globalUsageLimit ?? '').trim();
  if (normalizeNumericString(curGlobalRaw) !== normalizeNumericString(initGlobalRaw)) {
    patch.globalUsageLimit = parseExactFormNumber(curGlobalRaw);
  }

  const initPerRaw = String(initialForm?.perCustomerUsageLimit ?? '').trim();
  const curPerRaw = String(currentForm?.perCustomerUsageLimit ?? '').trim();
  if (normalizeNumericString(curPerRaw) !== normalizeNumericString(initPerRaw)) {
    patch.perCustomerUsageLimit = parseExactFormNumber(curPerRaw);
  }

  if (
    initialForm?.categoryId !== undefined ||
    currentForm?.categoryId !== undefined
  ) {
    const initCat = String(initialForm?.categoryId ?? '').trim() || null;
    const curCat = String(currentForm?.categoryId ?? '').trim() || null;
    if (curCat !== initCat) {
      patch.categoryId = curCat;
    }
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

const STORE_PHONE_RE = /^[0-9+ ().-]{6,20}$/;
const STORE_EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const STORE_LINK_PATH_RE = /^\/([^/\\\s][^\\\s]*)?$/;

function isPlainStoreText(value) {
  return !hasIsoControlChar(value) && !value.includes('<') && !value.includes('>');
}

function checkStoreText(errors, label, raw, { required = false, max }) {
  const value = raw == null ? '' : String(raw).trim();
  if (!value) {
    if (required) errors.push(`${label} là bắt buộc.`);
    return '';
  }
  if ([...value].length > max) {
    errors.push(`${label} tối đa ${max} ký tự.`);
  }
  if (!isPlainStoreText(value)) {
    errors.push(`${label} phải là văn bản thuần (không chứa ký tự điều khiển, < hoặc >).`);
  }
  return value;
}

function checkStorePhone(errors, label, raw) {
  const value = checkStoreText(errors, label, raw, { required: false, max: 20 });
  if (!value) return;
  const digitCount = (value.match(/\d/g) || []).length;
  if (!STORE_PHONE_RE.test(value) || digitCount < 6) {
    errors.push(`${label} phải gồm 6–20 ký tự (số, khoảng trắng, + ( ) . -) và có ít nhất 6 chữ số.`);
  }
}

export function resolveBannerInstant(inputValue, initialInputValue, initialIso) {
  const current = String(inputValue ?? '').trim();
  const initial = String(initialInputValue ?? '').trim();
  if (current === initial) {
    return initialIso || null;
  }
  return localDatetimeInputToIso(current);
}

export function validateStoreSettingsDraft(draft) {
  const errors = [];
  const store = draft?.store || {};
  const branches = Array.isArray(draft?.branches) ? draft.branches : [];
  const banners = Array.isArray(draft?.banners) ? draft.banners : [];
  const featuredIds = Array.isArray(draft?.featuredProductIds) ? draft.featuredProductIds : [];

  checkStoreText(errors, 'Tên cửa hàng', store.name, { required: true, max: 120 });
  checkStorePhone(errors, 'Hotline cửa hàng', store.hotline);
  const storeEmail = checkStoreText(errors, 'Email cửa hàng', store.email, { required: false, max: 254 });
  if (storeEmail && !STORE_EMAIL_RE.test(storeEmail)) {
    errors.push('Email cửa hàng không đúng định dạng.');
  }

  if (branches.length > 20) {
    errors.push('Tối đa 20 chi nhánh.');
  }
  branches.forEach((branch, index) => {
    const prefix = `Chi nhánh #${index + 1}`;
    checkStoreText(errors, `${prefix} — Tên`, branch?.name, { required: true, max: 120 });
    checkStoreText(errors, `${prefix} — Địa chỉ`, branch?.address, { required: true, max: 300 });
    checkStorePhone(errors, `${prefix} — Điện thoại`, branch?.phone);
    checkStoreText(errors, `${prefix} — Giờ mở cửa`, branch?.openingHours, { required: false, max: 120 });
  });

  if (banners.length > 10) {
    errors.push('Tối đa 10 banner trang chủ.');
  }
  banners.forEach((banner, index) => {
    const prefix = `Banner #${index + 1}`;
    if (!isValidUuid(banner?.imageId || '')) {
      errors.push(`${prefix} — Cần tải lên ảnh banner hợp lệ.`);
    }
    checkStoreText(errors, `${prefix} — Tiêu đề`, banner?.title, { required: true, max: 120 });
    checkStoreText(errors, `${prefix} — Phụ đề`, banner?.subtitle, { required: false, max: 300 });
    const linkPath = checkStoreText(errors, `${prefix} — Đường dẫn`, banner?.linkPath, { required: false, max: 300 });
    if (linkPath && !STORE_LINK_PATH_RE.test(linkPath)) {
      errors.push(`${prefix} — Đường dẫn phải bắt đầu bằng một dấu / và không chứa khoảng trắng hoặc \\.`);
    }

    const hasStartsInput = Boolean(banner?.startsAtInput && String(banner.startsAtInput).trim());
    const hasEndsInput = Boolean(banner?.endsAtInput && String(banner.endsAtInput).trim());
    if (hasStartsInput && !banner?.startsAt) {
      errors.push(`${prefix} — Thời gian bắt đầu không hợp lệ.`);
    }
    if (hasEndsInput && !banner?.endsAt) {
      errors.push(`${prefix} — Thời gian kết thúc không hợp lệ.`);
    }
    if (banner?.startsAt && banner?.endsAt) {
      const startMs = Date.parse(banner.startsAt);
      const endMs = Date.parse(banner.endsAt);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        errors.push(`${prefix} — Thời gian kết thúc phải sau thời gian bắt đầu.`);
      }
    }
  });

  if (featuredIds.length > 12) {
    errors.push('Tối đa 12 sản phẩm nổi bật.');
  }
  const seenFeatured = new Set();
  featuredIds.forEach((id, index) => {
    const clean = String(id ?? '').trim().toLowerCase();
    if (!isValidUuid(clean)) {
      errors.push(`Sản phẩm nổi bật #${index + 1} có UUID không hợp lệ.`);
    } else if (seenFeatured.has(clean)) {
      errors.push(`Sản phẩm nổi bật #${index + 1} bị trùng lặp.`);
    }
    seenFeatured.add(clean);
  });

  if (draft?.shippingFee !== undefined && draft?.shippingFee !== null && draft?.shippingFee !== '') {
    const rawFee = String(draft.shippingFee).trim();
    if (!/^(?:0|[1-9][0-9]{0,7})$/.test(rawFee) || BigInt(rawFee) > 10_000_000n) {
      errors.push('Phí vận chuyển phải là số nguyên từ 0 đến 10.000.000 VND.');
    }
  } else if (draft?.shippingFee === '') {
    errors.push('Phí vận chuyển là bắt buộc (0 đến 10.000.000 VND).');
  }

  if (Array.isArray(draft?.paymentMethods)) {
    if (draft.paymentMethods.length === 0) {
      errors.push('Cần có ít nhất một phương thức thanh toán.');
    } else {
      const seenCodes = new Set();
      let anyEnabled = false;
      let hasAnyIntegrationAvailable = false;
      let anyAvailableEnabled = false;
      draft.paymentMethods.forEach((pm, index) => {
        const code = String(pm?.code ?? '').trim().toUpperCase();
        if (!/^[A-Z][A-Z0-9_]*$/.test(code)) {
          errors.push(`Phương thức thanh toán #${index + 1} có mã không hợp lệ.`);
        } else if (seenCodes.has(code)) {
          errors.push(`Phương thức thanh toán ${code} bị trùng lặp.`);
        } else {
          seenCodes.add(code);
        }
        const integrationReady = pm?.integrationAvailable !== false;
        if (integrationReady) hasAnyIntegrationAvailable = true;
        if (pm?.enabled) {
          anyEnabled = true;
          if (integrationReady) anyAvailableEnabled = true;
        }
      });
      if (!anyEnabled) {
        errors.push('Phải giữ ít nhất một phương thức thanh toán đang bật.');
      } else if (hasAnyIntegrationAvailable && !anyAvailableEnabled) {
        errors.push(
          'Phải giữ ít nhất một phương thức thanh toán đã sẵn sàng tích hợp đang bật để khách hàng có thể đặt hàng.',
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
