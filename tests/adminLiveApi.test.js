import test from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import {
  attachAdminProductImage,
  createAdminBrand,
  createAdminCategory,
  createAdminProduct,
  createAdminVariant,
  deleteAdminBrand,
  deleteAdminCategory,
  listAdminBrands,
  listAdminCategories,
  listAdminProducts,
  listAllAdminTaxonomy,
  removeAdminProductImage,
  reorderAdminProductImages,
  replaceAdminVariantSpecifications,
  setAdminVariantEnabled,
  setPrimaryAdminProductImage,
  transitionAdminProduct,
  updateAdminBrand,
  updateAdminCategory,
  updateAdminProduct,
  updateAdminVariant,
  uploadAdminProductImage,
} from '../src/api/adminCatalog.js';
import {
  correctAdminInventory,
  getAdminInventoryHistory,
  getAdminInventoryVariant,
  listAdminInventory,
  replenishAdminInventory,
} from '../src/api/adminInventory.js';
import { getAdminBehaviorOverview } from '../src/api/adminBehavior.js';
import {
  getAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
} from '../src/api/adminOrders.js';
import {
  exportAdminSalesStatisticsCsv,
  getAdminSalesOverview,
  getAdminSalesStatistics,
} from '../src/api/adminSales.js';
import {
  approveAdminCancellationRequest,
  getAdminCancellationRequest,
  listAdminCancellationRequests,
  rejectAdminCancellationRequest,
} from '../src/api/adminCancellationRequests.js';
import {
  cashOutAdminCustomerPoints,
  createCashOutIdempotencyKey,
  getAdminCustomerPoints,
} from '../src/api/adminPoints.js';
import {
  getAdminCustomer,
  listAdminCustomers,
  reactivateAdminCustomer,
  suspendAdminCustomer,
} from '../src/api/adminCustomers.js';
import {
  createAdminVoucher,
  getAdminVoucher,
  grantAdminVoucher,
  listAdminVouchers,
  setAdminVoucherStatus,
  updateAdminVoucher,
} from '../src/api/adminVouchers.js';
import {
  getAdminStoreSettings,
  listAdminStoreSettingsRevisions,
  replaceAdminStoreSettings,
  uploadAdminBannerImage,
} from '../src/api/adminStoreSettings.js';
import {
  ApiError,
  exactJsonNumber,
  isExactJsonNumber,
  isExactNumericProperty,
  parseJsonLossless,
  stringifyJsonLossless,
} from '../src/api/client.js';
import { createImageUpload, completeImageUpload } from '../src/api/media.js';
import { tokens } from '../src/api/tokenStore.js';
import {
  applyThreeWayMerge,
  buildVoucherPatchPayload,
  canGrantVoucher,
  canToggleVoucherStatus,
  canonicalJson,
  computeTaxonomyReconciliation,
  computeVariantReconciliation,
  dateInputToUtcDayEndExclusive,
  dateInputToUtcDayStart,
  dateInputToUtcEndExclusive,
  dateInputToUtcStart,
  formatAdminError,
  formatDateTime,
  formatInteger,
  getBoundConflictChoice,
  getOrderAllowedActions,
  hasIsoControlChar,
  isoToLocalDatetimeInput,
  isValidPositiveLongId,
  isValidUuid,
  isValidWholeVndAmount,
  localDatetimeInputToIso,
  money,
  optionsMapToRows,
  reconcileThreeWay,
  resolveBannerInstant,
  resolveBoundConflictChoices,
  rowsToOptionsMap,
  rowsToSpecDocument,
  setBoundConflictChoice,
  specDocumentToRows,
  utcCalendarDaysBetween,
  validateStoreSettingsDraft,
} from '../src/features/admin/adminErrors.js';
import { parsePageParam } from '../src/features/admin/useListState.js';
import {
  isStoreSettingsEnabled,
  isVoucherCodeClaimEnabled,
} from '../src/features/admin/live/liveCapabilities.js';
import {
  abandonPendingStockCommand,
  clearPendingStockCommand,
  clearPendingStockCommandsForOtherGenerations,
  clearPendingStockDefiniteError,
  clearPendingStockSuccess,
  executePendingStockCommand,
  getPendingStockCommand,
  getPendingStockDefiniteError,
  getPendingStockSuccess,
  resetAllPendingStockCommands,
  setPendingStockCommand,
  subscribePendingStockCommand,
} from '../src/features/admin/live/pendingStockCommands.js';
import {
  abandonPendingCashOutCommand,
  clearPendingCashOutCommandsForOtherGenerations,
  clearPendingCashOutSuccess,
  executePendingCashOutCommand,
  getPendingCashOutCommand,
  getPendingCashOutDefiniteError,
  getPendingCashOutSuccess,
  resetAllPendingCashOutCommands,
} from '../src/features/admin/live/pendingCashOutCommands.js';

async function withStubbedFetch(fn) {
  const calls = [];
  const originalFetch = globalThis.fetch;
  tokens.clear();
  tokens.setAccess('admin-jwt-token');

  globalThis.fetch = async (url, init = {}) => {
    const parsedUrl = new URL(String(url));
    const parsedBody = init.body ? JSON.parse(init.body) : null;
    const entry = {
      method: init.method || 'GET',
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      searchParams: parsedUrl.searchParams,
      headers: init.headers || {},
      rawBody: init.body || null,
      body: parsedBody,
    };
    calls.push(entry);
    const response = entry.pathname.endsWith('/cash-out')
      ? { type: 'CASH_OUT', amountVnd: '-9007199254740993' }
      : parsedBody?.operationId
        ? { onHandAfter: '22', availableAfter: '22' }
        : { ok: true, items: [], totalItems: 0, totalPages: 1 };
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await fn(calls);
  } finally {
    globalThis.fetch = originalFetch;
    tokens.clear();
  }
}

test('adminCatalog APIs follow draft/version-1 endpoints, repeated status filters, and revision params', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminProducts({
      page: 0,
      size: 20,
      status: ['DRAFT', 'PUBLISHED', 'DRAFT'],
      q: '  ',
      includeDescendants: true, // omitted because categoryId is absent
      sort: 'name,asc',
    });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/catalog/products');
    assert.deepEqual(call.searchParams.getAll('status'), ['DRAFT', 'PUBLISHED']);
    assert.equal(call.searchParams.get('q'), null);
    assert.equal(call.searchParams.get('includeDescendants'), null);
    assert.equal(call.headers.Authorization, 'Bearer admin-jwt-token');

    await listAdminProducts({
      categoryId: 'cat-1',
      includeDescendants: true,
      q: 'iphone',
    });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('categoryId'), 'cat-1');
    assert.equal(call.searchParams.get('includeDescendants'), 'true');
    assert.equal(call.searchParams.get('q'), 'iphone');

    await createAdminProduct({ name: 'Laptop', categoryId: 'cat-1' });
    assert.equal(calls.at(-1).method, 'POST');
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products');

    await updateAdminProduct('prod-1', { expectedVersion: '1', expectedTaxonomyVersion: '2', name: 'Laptop Pro' });
    assert.equal(calls.at(-1).method, 'PATCH');
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1');

    await transitionAdminProduct('prod-1', 'publish', { expectedVersion: '2', expectedTaxonomyVersion: '2' });
    assert.equal(calls.at(-1).method, 'POST');
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1/publish');

    await createAdminVariant('prod-1', {
      expectedVersion: '2',
      expectedTaxonomyVersion: '2',
      sku: 'SKU-1',
      sellingPrice: { amount: 100000, currency: 'VND' },
    });
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1/variants');

    await updateAdminVariant('prod-1', 'var-1', { expectedVersion: '3', expectedTaxonomyVersion: '2', sku: 'SKU-2' });
    assert.equal(calls.at(-1).method, 'PATCH');
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1/variants/var-1');

    await setAdminVariantEnabled('prod-1', 'var-1', false, { expectedVersion: '4', expectedTaxonomyVersion: '2' });
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1/variants/var-1/disable');

    await replaceAdminVariantSpecifications('prod-1', 'var-1', {
      expectedVersion: '5',
      expectedTaxonomyVersion: '2',
      technicalSpecifications: { schema_version: 1, values: { ram_gb: 16 } },
    });
    assert.equal(calls.at(-1).method, 'PUT');
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/products/prod-1/variants/var-1/specifications');

    await listAdminCategories({ page: 0, size: 50, parentCategoryId: 'root' });
    assert.equal(calls.at(-1).searchParams.get('parentCategoryId'), 'root');

    await createAdminCategory({ expectedTaxonomyVersion: '2', name: 'Phones', parentCategoryId: null });
    assert.equal(calls.at(-1).pathname, '/api/admin/catalog/categories');

    await updateAdminCategory('cat-1', { expectedVersion: '1', expectedTaxonomyVersion: '3', name: 'Phones 2' });
    assert.equal(calls.at(-1).method, 'PATCH');

    await deleteAdminCategory('cat-1', { expectedVersion: '2', expectedTaxonomyVersion: '4' });
    assert.equal(calls.at(-1).method, 'DELETE');
    assert.equal(calls.at(-1).searchParams.get('expectedVersion'), '2');
    assert.equal(calls.at(-1).searchParams.get('expectedTaxonomyVersion'), '4');

    await listAdminBrands({ page: 0, size: 20, sort: 'code,asc' });
    assert.equal(calls.at(-1).searchParams.get('sort'), 'code,asc');

    await createAdminBrand({ code: 'apple', name: 'Apple' });
    await updateAdminBrand('brand-1', { expectedVersion: '0', name: 'Apple Inc.' });
    await deleteAdminBrand('brand-1', { expectedVersion: '1' });
    assert.equal(calls.at(-1).method, 'DELETE');
    assert.equal(calls.at(-1).searchParams.get('expectedVersion'), '1');

    await attachAdminProductImage('prod-1', {
      expectedVersion: '5',
      expectedTaxonomyVersion: '4',
      imageId: 'img-up-1',
      altText: 'Front view',
    });
    await setPrimaryAdminProductImage('prod-1', { expectedVersion: '6', expectedTaxonomyVersion: '4', imageId: 'img-1' });
    await reorderAdminProductImages('prod-1', { expectedVersion: '7', expectedTaxonomyVersion: '4', imageIds: ['img-1'] });
    await removeAdminProductImage('prod-1', 'img-1', {
      expectedVersion: '8',
      expectedTaxonomyVersion: '4',
      replacementImageId: 'img-2',
    });
    assert.equal(calls.at(-1).method, 'DELETE');
    assert.equal(calls.at(-1).searchParams.get('replacementImageId'), 'img-2');
  });
});

test('adminInventory and adminBehavior APIs serialize exact quantities, reasons, and days', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminInventory({ page: 1, size: 20, q: 'IP15', status: ['PUBLISHED', 'DRAFT'] });
    let call = calls.at(-1);
    assert.equal(call.pathname, '/api/admin/inventory/variants');
    assert.deepEqual(call.searchParams.getAll('status'), ['PUBLISHED', 'DRAFT']);
    assert.equal(call.searchParams.get('q'), 'IP15');

    await getAdminInventoryVariant('var-1');
    assert.equal(calls.at(-1).pathname, '/api/admin/inventory/variants/var-1');

    await getAdminInventoryHistory('var-1', { page: 0, size: 10 });
    assert.equal(calls.at(-1).pathname, '/api/admin/inventory/variants/var-1/history');

    await replenishAdminInventory('var-1', {
      operationId: 'op-1',
      delta: '25',
      reason: '   ', // blank optional reason should be omitted
    });
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/inventory/variants/var-1/replenishments');
    assert.deepEqual(call.body, { operationId: 'op-1', delta: '25' });

    await correctAdminInventory('var-1', {
      operationId: 'op-2',
      delta: '-3',
      reason: '  Stock count  ',
    });
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/inventory/variants/var-1/corrections');
    assert.deepEqual(call.body, { operationId: 'op-2', delta: '-3', reason: 'Stock count' });

    await getAdminBehaviorOverview(30);
    call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/behavior/overview');
    assert.equal(call.searchParams.get('days'), '30');
  });
});

test('adminErrors formats stale version, publication readiness violations, and reservation floor details', () => {
  const stale = formatAdminError(new ApiError(409, 'Conflict', {
    code: 'CATALOG_STALE_VERSION',
    expectedVersion: '3',
    currentVersion: '4',
  }));
  assert.equal(stale.isStale, true);
  assert.match(stale.details[0], /3.*4/);

  const readiness = formatAdminError(new ApiError(422, 'Invalid', {
    code: 'CATALOG_PUBLICATION_INVALID',
    violations: [{ path: 'variants', code: 'ENABLED_VARIANT_REQUIRED', message: 'Need 1 enabled variant' }],
  }));
  assert.equal(readiness.details[0], 'variants: Need 1 enabled variant');

  const floor = formatAdminError(new ApiError(409, 'Floor', {
    code: 'INVENTORY_RESERVATION_FLOOR',
    onHand: '5',
    reserved: '4',
    available: '1',
  }));
  assert.match(floor.details[0], /5.*4.*1/);
});

test('spec and option row helpers round-trip typed schema v1 specs and reject invalid keys', () => {
  const original = {
    schema_version: 1,
    values: {
      ram_gb: { value: 16, unit: 'GB' },
      has_5g: true,
      weight_g: 221,
      chip: 'A17 Pro',
    },
  };
  const rows = specDocumentToRows(original);
  const converted = rowsToSpecDocument(rows);
  assert.equal(converted.valid, true);
  assert.deepEqual(converted.document, original);

  const badSpecs = rowsToSpecDocument([
    { id: '1', key: 'RAM GB', type: 'string', value: '16', unit: '' },
    { id: '2', key: 'weight_g', type: 'number', value: '   ', unit: '' },
  ]);
  assert.equal(badSpecs.valid, false);
  assert.ok(badSpecs.rowErrors['1'].key);
  assert.ok(badSpecs.rowErrors['2'].value);

  const optRows = optionsMapToRows({ color: 'Titan', storage: '256GB' });
  const optMap = rowsToOptionsMap(optRows);
  assert.equal(optMap.valid, true);
  assert.deepEqual(optMap.options, { color: 'Titan', storage: '256GB' });
});

test('adminOrders APIs follow strict query params and status transition payloads', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminOrders({
      page: 1,
      size: 20,
      status: 'PENDING',
      orderNumber: '   ',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-09T00:00:00.000Z',
      sort: 'oldest',
    });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/orders');
    assert.equal(call.searchParams.get('orderNumber'), null);
    assert.equal(call.searchParams.get('status'), 'PENDING');
    assert.equal(call.searchParams.get('sort'), 'oldest');
    assert.equal(call.searchParams.get('from'), '2026-12-01T00:00:00.000Z');
    assert.equal(call.searchParams.get('to'), '2026-12-09T00:00:00.000Z');

    await getAdminOrder(42);
    call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/orders/42');
    assert.equal(call.search, '');

    await updateAdminOrderStatus(42, { status: 'CONFIRMED', reason: 'ignored' });
    call = calls.at(-1);
    assert.deepEqual(call.body, { status: 'CONFIRMED' });
    assert.equal('reason' in call.body, false);

    await updateAdminOrderStatus(42, { status: 'SHIPPING', reason: 'ignored' });
    call = calls.at(-1);
    assert.deepEqual(call.body, { status: 'SHIPPING' });
    assert.equal('reason' in call.body, false);

    await updateAdminOrderStatus(42, { status: 'COMPLETED', reason: 'should be stripped' });
    call = calls.at(-1);
    assert.equal(call.method, 'PATCH');
    assert.equal(call.pathname, '/api/admin/orders/42/status');
    assert.deepEqual(call.body, { status: 'COMPLETED' });
    assert.equal('reason' in call.body, false);

    await updateAdminOrderStatus(42, { status: 'CANCELLED', reason: '   ' });
    call = calls.at(-1);
    assert.deepEqual(call.body, { status: 'CANCELLED' });

    await updateAdminOrderStatus(42, { status: 'CANCELLED', reason: '  Out of stock  ' });
    call = calls.at(-1);
    assert.deepEqual(call.body, { status: 'CANCELLED', reason: 'Out of stock' });
  });
});

test('adminSales API pairs from/to strictly and omits blank search query', async () => {
  await withStubbedFetch(async (calls) => {
    await getAdminSalesOverview({
      from: '2026-12-01T00:00:00.000Z',
      to: undefined,
      q: '  ',
      sort: 'value',
      categoryId: 'cat-1',
      page: 0,
      size: 10,
    });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/sales/overview');
    assert.equal(call.searchParams.get('from'), null);
    assert.equal(call.searchParams.get('to'), null);
    assert.equal(call.searchParams.get('q'), null);
    assert.equal(call.searchParams.get('sort'), 'value');
    assert.equal(call.searchParams.get('categoryId'), 'cat-1');

    await getAdminSalesOverview({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-08T00:00:00.000Z',
      q: ' laptop ',
    });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('from'), '2026-12-01T00:00:00.000Z');
    assert.equal(call.searchParams.get('to'), '2026-12-08T00:00:00.000Z');
    assert.equal(call.searchParams.get('q'), 'laptop');
  });
});

test('adminCustomers APIs serialize filter queries and exact 3-key status commands', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminCustomers({
      page: 0,
      size: 25,
      sort: 'oldest',
      email: '  user@example.com ',
      username: '   ',
      status: 'ACTIVE',
    });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/customers');
    assert.equal(call.searchParams.get('email'), 'user@example.com');
    assert.equal(call.searchParams.get('username'), null);
    assert.equal(call.searchParams.get('status'), 'ACTIVE');
    assert.equal(call.searchParams.get('sort'), 'oldest');

    await getAdminCustomer(95);
    call = calls.at(-1);
    assert.equal(call.pathname, '/api/admin/customers/95');
    assert.equal(call.search, '');

    await suspendAdminCustomer(95, { reason: ' Abuse ', internalNote: ' Ticket #9 ' });
    call = calls.at(-1);
    assert.equal(call.method, 'PATCH');
    assert.equal(call.pathname, '/api/admin/customers/95/status');
    assert.deepEqual(call.body, {
      status: 'SUSPENDED',
      reason: 'Abuse',
      internalNote: 'Ticket #9',
    });

    await reactivateAdminCustomer(95, {
      identityVerified: true,
      verificationCaseReference: ' CASE-95 ',
    });
    call = calls.at(-1);
    assert.equal(call.method, 'PATCH');
    assert.deepEqual(call.body, {
      status: 'ACTIVE',
      identityVerified: true,
      verificationCaseReference: 'CASE-95',
    });
  });
});

test('adminVouchers APIs enforce creation/update/status/grant payload contracts', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminVouchers({ q: '  welcome ', type: 'PERCENTAGE', status: 'ACTIVE', sort: 'CODE_ASC' });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/vouchers');
    assert.equal(call.searchParams.get('q'), 'welcome');
    assert.equal(call.searchParams.get('type'), 'PERCENTAGE');
    assert.equal(call.searchParams.get('sort'), 'CODE_ASC');

    await getAdminVoucher(42);
    assert.equal(calls.at(-1).pathname, '/api/admin/vouchers/42');

    await createAdminVoucher({
      code: ' fix50 ',
      title: ' Giảm 50k ',
      description: '   ',
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      minimumSubtotal: 200000,
      maximumDiscount: 99999,
      enabled: true,
    });
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/vouchers');
    assert.deepEqual(call.body, {
      code: 'FIX50',
      title: 'Giảm 50k',
      description: null,
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      minimumSubtotal: 200000,
      maximumDiscount: null,
      validFrom: null,
      validUntil: null,
      globalUsageLimit: null,
      perCustomerUsageLimit: null,
      enabled: true,
    });

    await updateAdminVoucher(42, {
      title: ' New title ',
      description: null,
      enabled: false, // must be stripped from PATCH /api/admin/vouchers/{id}
    });
    call = calls.at(-1);
    assert.equal(call.method, 'PATCH');
    assert.equal(call.pathname, '/api/admin/vouchers/42');
    assert.deepEqual(call.body, { title: 'New title', description: null });
    assert.equal('enabled' in call.body, false);

    await setAdminVoucherStatus(42, false);
    call = calls.at(-1);
    assert.equal(call.method, 'PATCH');
    assert.equal(call.pathname, '/api/admin/vouchers/42/status');
    assert.deepEqual(call.body, { enabled: false });

    await grantAdminVoucher(42, '95');
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/vouchers/42/grants');
    assert.deepEqual(call.body, { customerId: 95 });
  });
});

test('adminErrors date helpers produce UTC ISO instants with from < to for same-day ranges', () => {
  const from = dateInputToUtcStart('2026-12-09');
  const to = dateInputToUtcEndExclusive('2026-12-09');
  assert.ok(from.endsWith('Z'));
  assert.ok(to.endsWith('Z'));
  assert.ok(Date.parse(from) < Date.parse(to));
  assert.equal(dateInputToUtcStart(''), null);
  assert.equal(dateInputToUtcEndExclusive('invalid'), null);

  const localInput = isoToLocalDatetimeInput('2026-12-09T02:30:00.000Z');
  assert.match(localInput, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  const backToIso = localDatetimeInputToIso(localInput);
  assert.equal(Date.parse(backToIso), Date.parse('2026-12-09T02:30:00.000Z'));
  assert.equal(localDatetimeInputToIso(''), null);

  const secInput = isoToLocalDatetimeInput('2026-12-09T02:30:59.000Z');
  assert.match(secInput, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:59$/);
  assert.equal(Date.parse(localDatetimeInputToIso(secInput)), Date.parse('2026-12-09T02:30:59.000Z'));

  assert.equal(dateInputToUtcDayStart('2026-12-09'), '2026-12-09T00:00:00.000Z');
  assert.equal(dateInputToUtcDayEndExclusive('2026-12-09'), '2026-12-10T00:00:00.000Z');
  assert.equal(dateInputToUtcDayStart('2026-02-29'), null);
  assert.equal(dateInputToUtcDayEndExclusive('2026-02-30'), null);
  assert.equal(dateInputToUtcDayStart('2024-02-29'), '2024-02-29T00:00:00.000Z');

  assert.equal(utcCalendarDaysBetween('2026-12-09', '2026-12-09'), 0);
  assert.equal(utcCalendarDaysBetween('2024-01-01', '2024-12-31'), 365);
  assert.equal(utcCalendarDaysBetween('2024-01-01', '2025-01-01'), 366);
  assert.equal(utcCalendarDaysBetween('2026-02-29', '2026-03-01'), null);
});

test('admin domain guards, validators, and localized error codes enforce backend invariants', () => {
  assert.deepEqual(getOrderAllowedActions('PENDING'), {
    canConfirm: true,
    canShip: false,
    canComplete: false,
    canCancel: true,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('CONFIRMED'), {
    canConfirm: false,
    canShip: true,
    canComplete: false,
    canCancel: true,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('SHIPPING'), {
    canConfirm: false,
    canShip: false,
    canComplete: true,
    canCancel: false,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('COMPLETED'), {
    canConfirm: false,
    canShip: false,
    canComplete: false,
    canCancel: false,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('CANCELLED'), {
    canConfirm: false,
    canShip: false,
    canComplete: false,
    canCancel: false,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('FAILED'), {
    canConfirm: false,
    canShip: false,
    canComplete: false,
    canCancel: false,
    requiresCancellationReason: false,
  });

  assert.equal(canGrantVoucher({ status: 'ACTIVE' }), true);
  assert.equal(canGrantVoucher({ status: 'SCHEDULED' }), false);
  assert.equal(canGrantVoucher({ status: 'DISABLED' }), false);
  assert.equal(canGrantVoucher({ status: 'EXPIRED' }), false);
  assert.equal(canGrantVoucher({ status: 'EXHAUSTED' }), false);

  const nowMs = Date.parse('2026-12-09T00:00:00Z');
  assert.equal(canToggleVoucherStatus({ status: 'ACTIVE', definition: { enabled: true } }, nowMs), true);
  assert.equal(
    canToggleVoucherStatus({ status: 'EXPIRED', remainingGlobalUsage: 10, definition: { enabled: false } }, nowMs),
    false,
  );
  assert.equal(
    canToggleVoucherStatus({ status: 'EXHAUSTED', remainingGlobalUsage: 0, definition: { enabled: false } }, nowMs),
    false,
  );
  assert.equal(
    canToggleVoucherStatus(
      { status: 'DISABLED', remainingGlobalUsage: 0, definition: { enabled: false } },
      nowMs,
    ),
    false,
  );
  assert.equal(
    canToggleVoucherStatus(
      { status: 'DISABLED', remainingGlobalUsage: 10, definition: { enabled: false, validUntil: '2026-12-08T23:59:59Z' } },
      nowMs,
    ),
    false,
  );
  assert.equal(
    canToggleVoucherStatus(
      { status: 'DISABLED', remainingGlobalUsage: 10, definition: { enabled: false, validUntil: '2026-12-10T00:00:00Z' } },
      nowMs,
    ),
    true,
  );

  assert.equal(isValidPositiveLongId('1'), true);
  assert.equal(isValidPositiveLongId('9223372036854775807'), true);
  assert.equal(isValidPositiveLongId('9223372036854775808'), false);
  assert.equal(isValidPositiveLongId('0'), false);
  assert.equal(isValidPositiveLongId('-5'), false);
  assert.equal(isValidPositiveLongId('abc'), false);

  assert.equal(hasIsoControlChar('CASE-2026-01'), false);
  assert.equal(hasIsoControlChar('CASE\n01'), true);
  assert.equal(hasIsoControlChar('CASE\u000001'), true);

  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidUuid('not-a-uuid'), false);

  assert.match(formatAdminError(new ApiError(409, 'Conflict', { code: 'ORDER_CONFLICT' })).message, /trạng thái đơn hàng/);
  assert.match(formatAdminError(new ApiError(400, 'Bad', { code: 'INVALID_ORDER_REQUEST' })).message, /đơn hàng không hợp lệ/);
  assert.match(formatAdminError(new ApiError(404, 'Missing', { code: 'ORDER_NOT_FOUND' })).message, /Không tìm thấy đơn hàng/);
  assert.match(formatAdminError(new ApiError(409, 'Conflict', { code: 'ADMIN_VOUCHER_ERROR' })).message, /voucher/i);
});

test('buildVoucherPatchPayload and voucher/order/sales/customer edge contracts behave strictly', async () => {
  const baseForm = {
    code: 'WELCOME10',
    title: 'Ưu đãi chào mừng',
    description: 'Đơn đầu tiên',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    minimumSubtotal: '100000',
    maximumDiscount: '50000',
    validFrom: '2026-12-01T00:00',
    validUntil: '2026-12-31T23:59:59',
    globalUsageLimit: '100',
    perCustomerUsageLimit: '1',
    enabled: true,
  };

  assert.equal(buildVoucherPatchPayload(baseForm, { ...baseForm }, false), null);

  assert.deepEqual(
    buildVoucherPatchPayload(baseForm, { ...baseForm, title: '  Tiêu đề mới  ' }, false),
    { title: 'Tiêu đề mới' },
  );

  assert.deepEqual(
    buildVoucherPatchPayload(
      baseForm,
      { ...baseForm, title: 'Đổi tên', code: 'HACKED', discountValue: '99' },
      true,
    ),
    { title: 'Đổi tên' },
  );

  assert.deepEqual(
    buildVoucherPatchPayload(
      baseForm,
      { ...baseForm, discountType: 'FIXED_AMOUNT', discountValue: '50000', maximumDiscount: '' },
      false,
    ),
    {
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      maximumDiscount: null,
    },
  );

  await withStubbedFetch(async (calls) => {
    await createAdminVoucher({
      code: 'pct20',
      title: 'Percent 20',
      description: 'Desc',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      minimumSubtotal: 0,
      maximumDiscount: 50000,
      validFrom: '2026-12-01T00:00:00.000Z',
      validUntil: '2026-12-31T23:59:59.000Z',
      globalUsageLimit: 100,
      perCustomerUsageLimit: 2,
      enabled: false,
    });
    let call = calls.at(-1);
    assert.equal(call.body.enabled, false);
    assert.equal(call.body.maximumDiscount, 50000);
    assert.equal(call.body.globalUsageLimit, 100);

    await updateAdminVoucher(42, {
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      maximumDiscount: 99999,
      validFrom: '',
      globalUsageLimit: '',
    });
    call = calls.at(-1);
    assert.deepEqual(call.body, {
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      maximumDiscount: null,
      validFrom: null,
      globalUsageLimit: null,
    });

    await assert.rejects(() => updateAdminVoucher(42, { enabled: false }), /Không có thay đổi/);

    await listAdminOrders({ orderNumber: '  ORD-123  ', sort: 'invalid' });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('orderNumber'), 'ORD-123');
    assert.equal(call.searchParams.get('sort'), 'newest');

    await getAdminSalesOverview({ from: undefined, to: '2026-12-09T00:00:00.000Z', sort: 'bad' });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('from'), null);
    assert.equal(call.searchParams.get('to'), null);
    assert.equal(call.searchParams.get('sort'), 'units');

    await listAdminCustomers({
      id: ' 42 ',
      displayName: ' Alice ',
      phone: ' 0901234567 ',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-10T00:00:00.000Z',
      sort: 'unknown',
    });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('id'), '42');
    assert.equal(call.searchParams.get('displayName'), 'Alice');
    assert.equal(call.searchParams.get('phone'), '0901234567');
    assert.equal(call.searchParams.get('from'), '2026-12-01T00:00:00.000Z');
    assert.equal(call.searchParams.get('to'), '2026-12-10T00:00:00.000Z');
    assert.equal(call.searchParams.get('sort'), 'newest');
  });
});

test('adminStoreSettings APIs enforce strict PUT keys, revision paging, and 3-step banner upload', async () => {
  await withStubbedFetch(async (calls) => {
    await getAdminStoreSettings();
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/store-settings');
    assert.equal(call.search, '');

    await replaceAdminStoreSettings({
      expectedVersion: 3,
      extraRootProp: 'ignored',
      store: { name: ' Chạm Tech ', hotline: '   ', email: ' support@chamtech.vn ', extra: 1 },
      branches: [
        {
          key: 'ui-only',
          name: ' Quận 1 ',
          address: ' 12 Lê Lợi ',
          phone: '',
          openingHours: ' 08:00-21:00 ',
          active: true,
        },
      ],
      banners: [
        {
          key: 'ui-only',
          imageId: '11111111-1111-4111-8111-111111111111',
          imageUrl: 'https://cdn.example/banner.png',
          title: ' Sale cuối năm ',
          subtitle: '   ',
          linkPath: ' /products ',
          active: true,
          startsAt: '',
          endsAt: null,
        },
      ],
      featuredProductIds: ['22222222-2222-4222-8222-222222222222'],
    });
    call = calls.at(-1);
    assert.equal(call.method, 'PUT');
    assert.equal(call.pathname, '/api/admin/store-settings');
    assert.deepEqual(call.body, {
      expectedVersion: 3,
      store: { name: 'Chạm Tech', hotline: null, email: 'support@chamtech.vn' },
      branches: [
        {
          name: 'Quận 1',
          address: '12 Lê Lợi',
          phone: null,
          openingHours: '08:00-21:00',
          active: true,
        },
      ],
      banners: [
        {
          imageId: '11111111-1111-4111-8111-111111111111',
          title: 'Sale cuối năm',
          subtitle: null,
          linkPath: '/products',
          active: true,
          startsAt: null,
          endsAt: null,
        },
      ],
      featuredProductIds: ['22222222-2222-4222-8222-222222222222'],
    });

    await listAdminStoreSettingsRevisions({ page: 1, size: 10 });
    call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/store-settings/revisions');
    assert.equal(call.searchParams.get('page'), '1');
    assert.equal(call.searchParams.get('size'), '10');
  });

  const originalFetch = globalThis.fetch;
  const uploadCalls = [];
  tokens.clear();
  tokens.setAccess('admin-jwt-token');

  try {
    await assert.rejects(
      () => uploadAdminBannerImage(new File(['abc'], 'banner.gif', { type: 'image/gif' })),
      /JPG, PNG hoặc WebP/,
    );
    await assert.rejects(
      () => uploadAdminBannerImage({ type: 'image/png', size: 10 * 1024 * 1024 + 1 }),
      /10 MiB/,
    );

    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      uploadCalls.push({ url: target, method: init.method || 'GET', headers: init.headers || {} });
      if (target.endsWith('/api/image-uploads')) {
        return new Response(
          JSON.stringify({
            id: '33333333-3333-4333-8333-333333333333',
            uploadUrl: 'https://storage.example/upload/banner-1',
            expiresAt: '2026-12-11T10:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (target === 'https://storage.example/upload/banner-1') {
        assert.equal(init.method, 'PUT');
        assert.equal(init.headers['Content-Type'], 'image/webp');
        assert.equal('Authorization' in init.headers, false);
        return new Response(null, { status: 200 });
      }
      if (target.endsWith('/api/image-uploads/33333333-3333-4333-8333-333333333333/complete')) {
        return new Response(
          JSON.stringify({
            id: '33333333-3333-4333-8333-333333333333',
            finalUrl: 'https://cdn.example/signed/banner-1.webp',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected URL: ${target}`);
    };

    const file = new File([new Uint8Array([1, 2, 3, 4])], 'hero.webp', { type: 'image/webp' });
    const uploaded = await uploadAdminBannerImage(file);
    assert.deepEqual(uploaded, {
      imageId: '33333333-3333-4333-8333-333333333333',
      imageUrl: 'https://cdn.example/signed/banner-1.webp',
    });
    assert.equal(uploadCalls.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
    tokens.clear();
  }
});

test('store settings validators, banner instant helper, and error formatting match backend rules', () => {
  const stale = formatAdminError(new ApiError(409, 'Stale', { code: 'STORE_SETTINGS_STALE' }));
  assert.equal(stale.isStale, true);
  assert.match(stale.message, /quản trị viên khác/);

  const invalidRef = formatAdminError(
    new ApiError(422, 'Ref', {
      code: 'STORE_SETTINGS_REFERENCE_INVALID',
      fieldErrors: { 'featuredProductIds[0]': ['must be a published product'] },
    }),
  );
  assert.equal(invalidRef.isStale, false);
  assert.equal(invalidRef.details[0], 'featuredProductIds[0]: must be a published product');

  assert.equal(
    resolveBannerInstant('2026-12-11T08:00', '2026-12-11T08:00', '2026-12-11T01:00:00.123456Z'),
    '2026-12-11T01:00:00.123456Z',
  );
  assert.equal(resolveBannerInstant('', '2026-12-11T08:00', '2026-12-11T01:00:00Z'), null);

  const validCheck = validateStoreSettingsDraft({
    store: { name: 'Chạm Tech', hotline: '1900 1234', email: 'support@chamtech.vn' },
    branches: [{ name: 'Quận 1', address: '12 Lê Lợi', phone: '028 1234 5678', openingHours: '08:00-21:00' }],
    banners: [
      {
        imageId: '11111111-1111-4111-8111-111111111111',
        title: 'Ưu đãi tháng 12',
        subtitle: 'Giảm đến 20%',
        linkPath: '/products?category=laptop',
        startsAt: '2026-12-01T00:00:00Z',
        endsAt: '2026-12-31T23:59:59Z',
      },
    ],
    featuredProductIds: ['22222222-2222-4222-8222-222222222222'],
  });
  assert.equal(validCheck.valid, true);

  const invalidCheck = validateStoreSettingsDraft({
    store: { name: '<script>', hotline: '123', email: 'not-an-email' },
    branches: Array.from({ length: 21 }, () => ({ name: 'A', address: 'B' })),
    banners: [
      {
        imageId: 'bad-uuid',
        title: 'Banner',
        linkPath: '//evil.com',
        startsAt: '2026-12-10T00:00:00Z',
        endsAt: '2026-12-10T00:00:00Z',
      },
    ],
    featuredProductIds: [
      '22222222-2222-4222-8222-222222222222',
      '22222222-2222-4222-8222-222222222222',
    ],
  });
  assert.equal(invalidCheck.valid, false);
  assert.ok(invalidCheck.errors.some((e) => e.includes('văn bản thuần')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('6 chữ số')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('Email')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('20 chi nhánh')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('ảnh banner')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('một dấu /')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('sau thời gian bắt đầu')));
  assert.ok(invalidCheck.errors.some((e) => e.includes('trùng lặp')));
});

test('parseJsonLossless, money, and grantAdminVoucher preserve >53-bit Java longs and exact amounts', async () => {
  const parsed = parseJsonLossless(
    '{"id":9007199254740993,"safe":42,"neg":-9223372036854775808,"text":"id 9007199254740993","price":{"amount":9007199254740993,"currency":"VND"}}',
  );
  assert.equal(parsed.id, '9007199254740993');
  assert.equal(parsed.safe, 42);
  assert.equal(parsed.neg, '-9223372036854775808');
  assert.equal(parsed.text, 'id 9007199254740993');
  assert.equal(parsed.price.amount, '9007199254740993');

  assert.equal(money('9007199254740993'), '9.007.199.254.740.993₫');
  assert.equal(money(9007199254740993n), '9.007.199.254.740.993₫');
  assert.equal(money('-125000.50'), '-125.000,5₫');

  await withStubbedFetch(async (calls) => {
    await grantAdminVoucher(42, '9007199254740993');
    const call = calls.at(-1);
    assert.equal(call.rawBody, '{"customerId":9007199254740993}');
    await assert.rejects(() => grantAdminVoucher(42, '9223372036854775808'), /không hợp lệ/);
    await assert.rejects(() => grantAdminVoucher(42, 'abc'), /không hợp lệ/);
  });
});

test('media upload endpoints refresh expired access tokens and uploadAdminProductImage returns imageId', async () => {
  const originalFetch = globalThis.fetch;
  const originalLocal = globalThis.localStorage;
  const originalSession = globalThis.sessionStorage;
  const makeStorage = () => {
    const map = new Map();
    return {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
  };
  globalThis.localStorage = makeStorage();
  globalThis.sessionStorage = makeStorage();
  tokens.clear();
  tokens.setAccess('expired-token');
  tokens.setRefresh('A'.repeat(43), false);

  let createAttempts = 0;
  let completeAttempts = 0;
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/api/auth/refresh')) {
      return new Response(
        JSON.stringify({
          tokenType: 'Bearer',
          accessTokenExpiresIn: 900,
          refreshToken: 'B'.repeat(43),
          refreshTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
        { status: 200, headers: { Authorization: 'Bearer refreshed-token' } },
      );
    }
    if (target.endsWith('/api/image-uploads')) {
      createAttempts += 1;
      if (createAttempts === 1) {
        return new Response(JSON.stringify({ message: 'Expired' }), { status: 401 });
      }
      assert.equal(init.headers.Authorization, 'Bearer refreshed-token');
      return new Response(
        JSON.stringify({
          id: '44444444-4444-4444-8444-444444444444',
          uploadUrl: 'https://storage.example/upload/item-1',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target === 'https://storage.example/upload/item-1') {
      assert.equal('Authorization' in (init.headers || {}), false);
      return new Response(null, { status: 200 });
    }
    if (target.endsWith('/complete')) {
      completeAttempts += 1;
      if (completeAttempts === 1) {
        return new Response(JSON.stringify({ message: 'Expired' }), { status: 401 });
      }
      return new Response(
        JSON.stringify({
          id: '44444444-4444-4444-8444-444444444444',
          finalUrl: 'https://cdn.example/item-1.png',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch target: ${target}`);
  };

  try {
    const file = new File([new Uint8Array([1, 2, 3])], 'item.png', { type: 'image/png' });
    const uploaded = await uploadAdminProductImage(file);
    assert.deepEqual(uploaded, {
      imageId: '44444444-4444-4444-8444-444444444444',
      imageUrl: 'https://cdn.example/item-1.png',
    });
    assert.equal(createAttempts, 2);
    assert.equal(completeAttempts, 2);

    const directCreate = await createImageUpload('image/png');
    assert.equal(directCreate.id, '44444444-4444-4444-8444-444444444444');
    const directComplete = await completeImageUpload('44444444-4444-4444-8444-444444444444');
    assert.equal(directComplete.id, '44444444-4444-4444-8444-444444444444');
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocal;
    globalThis.sessionStorage = originalSession;
    tokens.clear();
  }
});

test('voucher claimableByCode, __proto__ options, UTC formatting, page bounds, and capabilities work strictly', async () => {
  // claimableByCode omitted when undefined, sent when explicit, and allowed on frozen PATCH when supported
  const frozenPatch = buildVoucherPatchPayload(
    { title: 'Same', description: 'Desc', claimableByCode: false },
    { title: 'Same', description: 'Desc', claimableByCode: true },
    true,
  );
  assert.deepEqual(frozenPatch, { claimableByCode: true });

  await withStubbedFetch(async (calls) => {
    await createAdminVoucher({
      code: 'MAIN1',
      title: 'Main',
      discountType: 'FIXED_AMOUNT',
      discountValue: 10000,
    });
    assert.equal('claimableByCode' in calls.at(-1).body, false);

    await createAdminVoucher({
      code: 'CLAIM1',
      title: 'Claim',
      discountType: 'FIXED_AMOUNT',
      discountValue: 10000,
      claimableByCode: true,
    });
    assert.equal(calls.at(-1).body.claimableByCode, true);

    await updateAdminVoucher(42, { claimableByCode: false });
    assert.deepEqual(calls.at(-1).body, { claimableByCode: false });
  });

  // __proto__ option round-trip
  const protoOpt = rowsToOptionsMap([{ id: '1', key: '__proto__', value: 'v1' }]);
  assert.equal(protoOpt.valid, true);
  assert.deepEqual(Object.getOwnPropertyDescriptor(protoOpt.options, '__proto__')?.value, 'v1');
  assert.equal(JSON.stringify(protoOpt.options), '{"__proto__":"v1"}');
  assert.deepEqual(
    optionsMapToRows(protoOpt.options).map(({ key, value }) => ({ key, value })),
    [{ key: '__proto__', value: 'v1' }],
  );

  // Explicit UTC formatting and year 0001 date parsing
  const formattedUtc = formatDateTime('2026-12-09T00:05:00Z', { timeZone: 'UTC' });
  assert.match(formattedUtc, /00:05/);
  assert.equal(dateInputToUtcDayStart('0001-01-01'), '0001-01-01T00:00:00.000Z');
  assert.equal(dateInputToUtcDayEndExclusive('0001-01-01'), '0001-01-02T00:00:00.000Z');

  // Strict page parsing and offset caps
  assert.deepEqual(parsePageParam('2abc', { size: 10 }), {
    page: 1,
    invalidPage: true,
    invalidOffset: false,
  });
  assert.deepEqual(parsePageParam('1002', { size: 10, maxOffset: 10_000 }), {
    page: 1002,
    invalidPage: false,
    invalidOffset: true,
  });
  assert.deepEqual(parsePageParam('9999999999999999999999', { size: 10, maxOffset: 10_000 }), {
    page: 2_147_483_648,
    invalidPage: false,
    invalidOffset: true,
  });

  // Capabilities default enabled on main (post PR #40), with explicit opt-out for legacy backends
  assert.equal(isStoreSettingsEnabled({}), true);
  assert.equal(isVoucherCodeClaimEnabled({}), true);
  assert.equal(isStoreSettingsEnabled({ VITE_ADMIN_STORE_SETTINGS_ENABLED: 'false' }), false);
  assert.equal(isVoucherCodeClaimEnabled({ VITE_ADMIN_STORE_SETTINGS_ENABLED: 'false' }), false);
  assert.equal(isVoucherCodeClaimEnabled({ VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED: 'false' }), false);
  assert.equal(
    isVoucherCodeClaimEnabled({
      VITE_ADMIN_STORE_SETTINGS_ENABLED: 'false',
      VITE_ADMIN_VOUCHER_CODE_CLAIM_ENABLED: 'true',
    }),
    true,
  );
});

test('three-way reconciliation carries forward untouched server edits and flags conflicts', () => {
  const fields = [
    { key: 'name', label: 'Tên' },
    { key: 'description', label: 'Mô tả' },
    {
      key: 'options',
      label: 'Thuộc tính',
      equals: (a, b) => canonicalJson(a) === canonicalJson(b),
    },
  ];
  const base = { name: 'Phone', description: 'Old desc', options: { color: 'Black' } };
  const local = { name: 'Phone Pro', description: 'Old desc', options: { color: 'Black' } };
  const server = { name: 'Phone', description: 'Server desc', options: { color: 'Titan' } };

  const recon = reconcileThreeWay(base, local, server, fields);
  assert.equal(recon.hasConflicts, false);
  assert.deepEqual(
    recon.autoMerged.map((m) => m.key),
    ['description', 'options'],
  );
  assert.deepEqual(applyThreeWayMerge(base, local, server, fields, {}), {
    name: 'Phone Pro',
    description: 'Server desc',
    options: { color: 'Titan' },
  });

  // Conflicting edits on name
  const conflictLocal = { ...local, name: 'Phone Local' };
  const conflictServer = { ...server, name: 'Phone Server' };
  const conflictRecon = reconcileThreeWay(base, conflictLocal, conflictServer, fields);
  assert.equal(conflictRecon.hasConflicts, true);
  assert.deepEqual(
    conflictRecon.conflicts.map((c) => c.key),
    ['name'],
  );
  assert.equal(
    applyThreeWayMerge(base, conflictLocal, conflictServer, fields, { name: 'server' }).name,
    'Phone Server',
  );
  assert.equal(
    applyThreeWayMerge(base, conflictLocal, conflictServer, fields, { name: 'local' }).name,
    'Phone Local',
  );
});

test('pendingStockCommands retains unresolved commands across dialog unmount and clears on session change', () => {
  resetAllPendingStockCommands();
  const cmd = { operationId: 'op-123', mode: 'replenish', delta: '10', reason: '', status: 'uncertain' };
  setPendingStockCommand(1, 'var-a', cmd);
  assert.deepEqual(getPendingStockCommand(1, 'var-a'), cmd);
  assert.equal(getPendingStockCommand(2, 'var-a'), null);

  clearPendingStockCommandsForOtherGenerations(2);
  assert.equal(getPendingStockCommand(1, 'var-a'), null);

  setPendingStockCommand(2, 'var-b', cmd);
  clearPendingStockCommand(2, 'var-b');
  assert.equal(getPendingStockCommand(2, 'var-b'), null);
});

test('lossless JSON, specs, voucher limits, settings versions, integer formatting, and date bounds enforce exactness', async () => {
  const parsed = parseJsonLossless(
    '{"bigInt":9007199254740993,"bigDec":1234567890123456.789,"bigExp":1e25,"safeExp":1.5e2,"qty":{"value":9007199254740993,"unit":"ops"},"__proto__":{"polluted":true}}',
  );
  assert.equal(parsed.bigInt, '9007199254740993');
  assert.equal(parsed.bigDec, '1234567890123456.789');
  assert.equal(parsed.bigExp, '1e25');
  assert.equal(parsed.safeExp, 150);
  assert.equal(isExactNumericProperty(parsed, 'bigInt'), true);
  assert.equal(isExactNumericProperty(parsed, 'bigDec'), true);
  assert.equal(isExactNumericProperty(parsed, 'bigExp'), true);
  assert.equal(isExactNumericProperty(parsed.qty, 'value'), true);
  assert.deepEqual(Object.getOwnPropertyDescriptor(parsed, '__proto__')?.value, { polluted: true });

  // Typed technical specification round-trip keeps large numeric & quantity values as JSON number tokens
  const specDoc = parseJsonLossless(
    '{"schema_version":1,"values":{"cycles":9007199254740993,"rate":{"value":9007199254740993,"unit":"ops"},"ratio":1234567890123456.789}}',
  );
  const specRows = specDocumentToRows(specDoc);
  assert.deepEqual(
    specRows.map((r) => ({ key: r.key, type: r.type, value: r.value, unit: r.unit })),
    [
      { key: 'cycles', type: 'number', value: '9007199254740993', unit: '' },
      { key: 'rate', type: 'quantity', value: '9007199254740993', unit: 'ops' },
      { key: 'ratio', type: 'number', value: '1234567890123456.789', unit: '' },
    ],
  );
  const rebuilt = rowsToSpecDocument(specRows);
  assert.equal(rebuilt.valid, true);
  const rawSpecJson = stringifyJsonLossless(rebuilt.document);
  assert.equal(
    rawSpecJson,
    '{"schema_version":1,"values":{"cycles":9007199254740993,"rate":{"value":9007199254740993,"unit":"ops"},"ratio":1234567890123456.789}}',
  );

  // Adjacent >53-bit Java long voucher limits do not compare equal
  const patchBigLimit = buildVoucherPatchPayload(
    { title: 'T', description: '', globalUsageLimit: '9007199254740992' },
    { title: 'T', description: '', globalUsageLimit: '9007199254740993' },
    false,
  );
  assert.deepEqual(patchBigLimit, { globalUsageLimit: '9007199254740993' });

  // formatInteger preserves large integer strings
  assert.equal(formatInteger('9007199254740993'), '9.007.199.254.740.993');

  // Grant rejects unsafe JS number, accepts BigInt/string; voucher adapters reject non-boolean claimableByCode;
  // settings rejects unsafe expectedVersion and preserves exact >53-bit version
  await withStubbedFetch(async (calls) => {
    await assert.rejects(() => grantAdminVoucher(42, Number('9007199254740993')), /giới hạn an toàn/);
    await grantAdminVoucher(42, 9007199254740993n);
    assert.equal(calls.at(-1).rawBody, '{"customerId":9007199254740993}');

    await assert.rejects(
      () =>
        createAdminVoucher({
          code: 'BAD',
          title: 'Bad',
          discountType: 'FIXED_AMOUNT',
          discountValue: 1000,
          claimableByCode: 'false',
        }),
      /boolean/,
    );
    await assert.rejects(
      () => updateAdminVoucher(42, { claimableByCode: 'false' }),
      /boolean/,
    );

    await assert.rejects(
      () =>
        replaceAdminStoreSettings({
          expectedVersion: Number('9007199254740993'),
          store: { name: 'S' },
          branches: [],
          banners: [],
          featuredProductIds: [],
        }),
      /giới hạn số nguyên an toàn/,
    );
    await replaceAdminStoreSettings({
      expectedVersion: '9007199254740993',
      store: { name: 'S' },
      branches: [],
      banners: [],
      featuredProductIds: [],
    });
    assert.match(calls.at(-1).rawBody, /"expectedVersion":9007199254740993/);
  });

  // exactJsonNumber sanity
  assert.equal(stringifyJsonLossless({ a: exactJsonNumber('1e25') }), '{"a":1e25}');

  // Date bounds: 9999-12-31 end exclusive exceeds < +10000-01-01T00:00:00Z -> null; year 0050 does not become 1950
  assert.equal(dateInputToUtcDayEndExclusive('9999-12-31'), null);
  assert.equal(dateInputToUtcDayStart('9999-12-31'), '9999-12-31T00:00:00.000Z');
  const start0050 = dateInputToUtcStart('0050-06-15');
  assert.ok(start0050 && start0050.startsWith('0050-06-'));
  const start0001 = dateInputToUtcStart('0001-01-01');
  assert.ok(start0001 === null || Date.parse(start0001) >= Date.parse('0001-01-01T00:00:00.000Z'));
  const end9999 = dateInputToUtcEndExclusive('9999-12-31');
  assert.ok(end9999 === null || Date.parse(end9999) < Date.parse('+010000-01-01T00:00:00.000Z'));
});

test('pendingStockCommands observable lifecycle blocks concurrent replacement across remount and compares operationId on settle', async () => {
  resetAllPendingStockCommands();
  const observedStatuses = [];
  const unsubscribe = subscribePendingStockCommand(() => {
    observedStatuses.push(getPendingStockCommand(1, 'var-life')?.status ?? 'cleared');
  });

  let resolveFirst;
  let rejectSecond;
  try {
    const firstPromise = executePendingStockCommand({
      generation: 1,
      variantId: 'var-life',
      command: { operationId: 'op-1', mode: 'replenish', delta: '5', reason: '' },
      executor: () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    });

    // Simulate Back/Forward unmount + remount observing the pending command
    const remountSnapshot = getPendingStockCommand(1, 'var-life');
    assert.equal(remountSnapshot?.status, 'pending');
    assert.equal(remountSnapshot?.operationId, 'op-1');
    assert.equal(abandonPendingStockCommand(1, 'var-life', 'op-1'), false);
    assert.equal(clearPendingStockCommand(1, 'var-life', 'wrong-op'), false);

    // Second POST / Start new operation while first is pending must be rejected
    await assert.rejects(
      () =>
        executePendingStockCommand({
          generation: 1,
          variantId: 'var-life',
          command: { operationId: 'op-2', mode: 'replenish', delta: '5', reason: '' },
          executor: async () => ({ onHandAfter: 10 }),
        }),
      /đang được xử lý/,
    );

    resolveFirst({ onHandAfter: 15, availableAfter: 15 });
    await firstPromise;
    assert.equal(getPendingStockCommand(1, 'var-life'), null);
    assert.equal(getPendingStockSuccess(1, 'var-life')?.operationId, 'op-1');
    assert.equal(clearPendingStockSuccess(1, 'var-life', 'wrong-op'), false);
    assert.equal(clearPendingStockSuccess(1, 'var-life', 'op-1'), true);
    assert.equal(getPendingStockSuccess(1, 'var-life'), null);

    // Uncertain 503 transitions pending -> uncertain, allows same-ID retry, blocks different ID until abandoned
    await assert.rejects(
      () =>
        executePendingStockCommand({
          generation: 1,
          variantId: 'var-life',
          command: { operationId: 'op-503', mode: 'correct', delta: '-2', reason: 'Kiểm kê' },
          executor: async () => {
            throw new ApiError(503, 'Service unavailable', null);
          },
        }),
      /Service unavailable/,
    );

    const uncertain = getPendingStockCommand(1, 'var-life');
    assert.equal(uncertain?.status, 'uncertain');
    assert.equal(uncertain?.operationId, 'op-503');

    await assert.rejects(
      () =>
        executePendingStockCommand({
          generation: 1,
          variantId: 'var-life',
          command: { operationId: 'op-new', mode: 'correct', delta: '-2', reason: 'Kiểm kê' },
          executor: async () => ({ onHandAfter: 8 }),
        }),
      /cùng mã thao tác/,
    );

    const retriedIds = [];
    await executePendingStockCommand({
      generation: 1,
      variantId: 'var-life',
      command: { operationId: 'op-503', mode: 'correct', delta: '-2', reason: 'Kiểm kê' },
      executor: async (cmd) => {
        retriedIds.push(cmd.operationId);
        return { onHandAfter: 8 };
      },
    });
    assert.deepEqual(retriedIds, ['op-503']);
    assert.equal(getPendingStockCommand(1, 'var-life'), null);

    // Stale error settlement cannot overwrite a newer operation record
    const stalePromise = executePendingStockCommand({
      generation: 1,
      variantId: 'var-stale',
      command: { operationId: 'op-old', mode: 'replenish', delta: '1', reason: '' },
      executor: () =>
        new Promise((_, reject) => {
          rejectSecond = reject;
        }),
    });
    assert.equal(clearPendingStockCommand(1, 'var-stale', 'op-old'), true);
    setPendingStockCommand(1, 'var-stale', {
      operationId: 'op-newer',
      mode: 'replenish',
      delta: '3',
      reason: '',
      status: 'uncertain',
    });
    rejectSecond(new ApiError(503, 'Late 503', null));
    await assert.rejects(() => stalePromise, /Late 503/);
    assert.equal(getPendingStockCommand(1, 'var-stale')?.operationId, 'op-newer');
    assert.equal(abandonPendingStockCommand(1, 'var-stale', 'op-newer'), true);
    assert.equal(getPendingStockCommand(1, 'var-stale'), null);

    // Definite error (e.g. 409) clears pending command while exposing definite error across remounts
    await assert.rejects(
      () =>
        executePendingStockCommand({
          generation: 1,
          variantId: 'var-def',
          command: { operationId: 'op-409', mode: 'correct', delta: '-999', reason: 'Kiểm kê' },
          executor: async () => {
            throw new ApiError(409, 'Floor violated', { code: 'INVENTORY_RESERVATION_FLOOR' });
          },
        }),
      /Floor violated/,
    );
    assert.equal(getPendingStockCommand(1, 'var-def'), null);
    const defErr = getPendingStockDefiniteError(1, 'var-def');
    assert.equal(defErr?.operationId, 'op-409');
    assert.equal(defErr?.mode, 'correct');
    assert.equal(defErr?.delta, '-999');
    assert.equal(defErr?.reason, 'Kiểm kê');
    assert.equal(defErr?.error?.code, 'INVENTORY_RESERVATION_FLOOR');
    assert.equal(clearPendingStockDefiniteError(1, 'var-def'), true);
    assert.equal(getPendingStockDefiniteError(1, 'var-def'), null);

    assert.ok(observedStatuses.includes('pending'));
    assert.ok(observedStatuses.includes('uncertain'));
    assert.ok(observedStatuses.includes('cleared'));
  } finally {
    unsubscribe();
    resetAllPendingStockCommands();
  }
});

test('bound conflict choices invalidate when server refetch advances revision or changes values', () => {
  const fields = [
    { key: 'name', label: 'Tên' },
    { key: 'description', label: 'Mô tả' },
  ];
  const base = { name: 'A', description: 'D0' };
  const local = { name: 'Local Name', description: 'D0' };
  const serverV2 = { name: 'Server V2', description: 'Server Desc V2' };

  const reconV2 = reconcileThreeWay(base, local, serverV2, fields);
  assert.deepEqual(reconV2.conflicts.map((c) => c.key), ['name']);
  const rev2Choices = setBoundConflictChoice({}, '2:1', reconV2.conflicts[0], 'local');
  assert.equal(getBoundConflictChoice(rev2Choices, '2:1', reconV2.conflicts[0]), 'local');
  assert.equal(resolveBoundConflictChoices(rev2Choices, '2:1', reconV2.conflicts).allValid, true);

  // Refetch advances to v3 with updated conflicting name and non-conflicting description
  const serverV3 = { name: 'Server V3', description: 'Server Desc V3' };
  const reconV3 = reconcileThreeWay(base, local, serverV3, fields);
  assert.equal(getBoundConflictChoice(rev2Choices, '3:1', reconV3.conflicts[0]), null);
  assert.equal(resolveBoundConflictChoices(rev2Choices, '3:1', reconV3.conflicts).allValid, false);
  assert.throws(
    () =>
      applyThreeWayMerge(
        base,
        local,
        serverV3,
        fields,
        resolveBoundConflictChoices(rev2Choices, '3:1', reconV3.conflicts).choices,
      ),
    /Missing conflict resolution choice/,
  );

  // Even same revision key cannot reuse choice if server or local value changed
  assert.equal(getBoundConflictChoice(rev2Choices, '2:1', reconV3.conflicts[0]), null);

  // Re-choosing for v3 allows merge while preserving nonconflicting description from v3
  const rev3Choices = setBoundConflictChoice(rev2Choices, '3:1', reconV3.conflicts[0], 'server');
  const resolvedV3 = resolveBoundConflictChoices(rev3Choices, '3:1', reconV3.conflicts);
  assert.equal(resolvedV3.allValid, true);
  assert.deepEqual(applyThreeWayMerge(base, local, serverV3, fields, resolvedV3.choices), {
    name: 'Server V3',
    description: 'Server Desc V3',
  });
});

test('actual QueryClient structural sharing preserves exact spec numbers and distinguishes numeric strings', async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const key = ['admin', 'products', 'detail', 'prod-1', 1];

  const v1 = parseJsonLossless(
    '{"id":"prod-1","version":"1","taxonomyVersion":"1","variants":[{"id":"var-1","sku":"SKU-1","sellingPrice":{"amount":100000,"currency":"VND"},"options":{"color":"Black"},"technicalSpecifications":{"schema_version":1,"values":{"cycles":9007199254740993,"serial_text":"9007199254740993","ratio":1234567890123456.789,"rate":{"value":9007199254740993,"unit":"ops"},"sibling":"old"}}}]}',
  );
  queryClient.setQueryData(key, v1);

  // Refetch where sibling fields change so QueryClient.replaceEqualDeep clones container objects
  const v2 = parseJsonLossless(
    '{"id":"prod-1","version":"2","taxonomyVersion":"1","variants":[{"id":"var-1","sku":"SKU-1","sellingPrice":{"amount":100000,"currency":"VND"},"options":{"color":"Black"},"technicalSpecifications":{"schema_version":1,"values":{"cycles":9007199254740993,"serial_text":"9007199254740993","ratio":1234567890123456.789,"rate":{"value":9007199254740993,"unit":"ops"},"sibling":"updated"}}}]}',
  );
  queryClient.setQueryData(key, v2);

  const cached = queryClient.getQueryData(key);
  const cachedSpec = cached.variants[0].technicalSpecifications;
  assert.equal(isExactJsonNumber(cachedSpec.values.cycles), true);
  assert.equal(cachedSpec.values.cycles.raw, '9007199254740993');
  assert.equal(typeof cachedSpec.values.serial_text, 'string');
  assert.equal(cachedSpec.values.serial_text, '9007199254740993');
  assert.equal(isExactJsonNumber(cachedSpec.values.rate.value), true);

  const rows = specDocumentToRows(cachedSpec);
  const cyclesRow = rows.find((r) => r.key === 'cycles');
  const serialRow = rows.find((r) => r.key === 'serial_text');
  assert.equal(cyclesRow?.type, 'number');
  assert.equal(serialRow?.type, 'string');

  const rebuilt = rowsToSpecDocument(rows);
  assert.equal(rebuilt.valid, true);
  assert.equal(canonicalJson(cachedSpec), canonicalJson(rebuilt.document));
  assert.notEqual(
    canonicalJson(exactJsonNumber('9007199254740993')),
    canonicalJson('9007199254740993'),
  );

  const wire = stringifyJsonLossless(rebuilt.document);
  assert.match(wire, /"cycles":9007199254740993/);
  assert.match(wire, /"serial_text":"9007199254740993"/);
  assert.match(wire, /"ratio":1234567890123456\.789/);
  assert.match(wire, /"rate":\{"value":9007199254740993,"unit":"ops"\}/);
  queryClient.clear();
});

test('taxonomy conflict recomputes live from current draft and variant rebase blocks invalid incomplete rows', () => {
  // Taxonomy: editing currentDraft updates recon live and invalidates previous choice
  const catMergeFields = [
    { key: 'name', label: 'Tên danh mục' },
    { key: 'parentCategoryId', label: 'Danh mục cha' },
  ];
  const pendingConflict = {
    targetId: 'cat-1',
    targetVersion: '1',
    taxonomyVersion: '4',
    latest: { id: 'cat-1', name: 'Server Name', parentCategoryId: 'p-server', version: '2' },
    baseSnap: { name: 'Original', parentCategoryId: 'p0' },
    localSnap: { name: 'Staged Local', parentCategoryId: 'p0' },
    serverSnap: { name: 'Server Name', parentCategoryId: 'p-server' },
    mergeFields: catMergeFields,
  };
  const taxRecon1 = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: { id: 'cat-1', version: '1', name: 'Staged Local', parentCategoryId: 'p0' },
    isCategory: true,
    conflictChoices: {},
    mergeFields: catMergeFields,
  });
  const taxChoices = setBoundConflictChoice(
    {},
    taxRecon1.revisionKey,
    taxRecon1.recon.conflicts[0],
    'local',
  );
  // If draft was modified to another local value, liveLocalSnap reflects it and old choice is invalid
  const taxReconEdited = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: { id: 'cat-1', version: '1', name: 'Edited After Stage', parentCategoryId: 'p0' },
    isCategory: true,
    conflictChoices: taxChoices,
    mergeFields: catMergeFields,
  });
  assert.equal(taxReconEdited.liveLocalSnap.name, 'Edited After Stage');
  assert.equal(taxReconEdited.canApply, false);

  // Taxonomy: live listQuery advancing v2 -> v3 updates latest/recon and invalidates v2 choice
  const taxReconV2 = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: { id: 'cat-1', version: '1', name: 'Staged Local', parentCategoryId: 'p0' },
    isCategory: true,
    conflictChoices: {},
    mergeFields: catMergeFields,
    liveItems: [{ id: 'cat-1', name: 'Server V2', parentCategoryId: 'p-server', version: '2' }],
    liveTaxonomyVersion: '4',
  });
  const taxV2Choice = setBoundConflictChoice(
    {},
    taxReconV2.revisionKey,
    taxReconV2.recon.conflicts[0],
    'server',
  );
  const taxReconV3 = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: { id: 'cat-1', version: '1', name: 'Staged Local', parentCategoryId: 'p0' },
    isCategory: true,
    conflictChoices: taxV2Choice,
    mergeFields: catMergeFields,
    liveItems: [{ id: 'cat-1', name: 'Server V3', parentCategoryId: 'p-server', version: '3' }],
    liveTaxonomyVersion: '5',
  });
  assert.equal(taxReconV3.latest?.version, '3');
  assert.equal(taxReconV3.latest?.name, 'Server V3');
  assert.equal(taxReconV3.canApply, false);

  const taxReconMissing = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: { id: 'cat-1', version: '1', name: 'Staged Local', parentCategoryId: 'p0' },
    isCategory: true,
    conflictChoices: taxV2Choice,
    mergeFields: catMergeFields,
    liveItems: [],
    liveTaxonomyVersion: '6',
  });
  assert.equal(taxReconMissing.missingOnServer, true);
  assert.equal(taxReconMissing.canApply, false);

  // Variant: incomplete option or spec row blocks Apply instead of falling back to baseSnap and discarding rows
  const variantMergeFields = [
    { key: 'sku', label: 'SKU' },
    { key: 'amount', label: 'Giá bán' },
    { key: 'options', label: 'Thuộc tính biến thể', equals: (a, b) => canonicalJson(a) === canonicalJson(b) },
    {
      key: 'technicalSpecifications',
      label: 'Thông số kỹ thuật',
      equals: (a, b) => canonicalJson(a) === canonicalJson(b),
    },
  ];
  const variantRecon = computeVariantReconciliation({
    draft: {
      id: 'var-1',
      sku: 'SKU-NEW',
      amount: '200000',
      optionRows: [{ id: 'opt-1', key: 'ram', value: '' }], // incomplete option row
      specRows: [{ id: 'spec-1', key: 'Invalid Key', type: 'string', value: 'v', unit: '' }],
      original: {
        id: 'var-1',
        sku: 'SKU-OLD',
        sellingPrice: { amount: 200000 },
        options: { color: 'Black' },
        technicalSpecifications: { schema_version: 1, values: { weight: 100 } },
      },
    },
    latestServerVariant: {
      id: 'var-1',
      sku: 'SKU-OLD',
      sellingPrice: { amount: 200000 },
      options: { color: 'Silver' },
      technicalSpecifications: { schema_version: 1, values: { weight: 120 } },
    },
    revisionKey: '2:1:var-1',
    conflictChoices: {},
    mergeFields: variantMergeFields,
  });
  assert.equal(variantRecon.localOptionsInvalid, true);
  assert.equal(variantRecon.localSpecsInvalid, true);
  assert.equal(variantRecon.localRowsInvalid, true);
  assert.equal(variantRecon.canApply, false);
  assert.equal(
    variantRecon.recon.autoMerged.some(
      (m) => m.key === 'options' || m.key === 'technicalSpecifications',
    ),
    false,
  );
});

test('voucher money adapters enforce 30-digit whole-VND contract and reject unsafe JS numbers', async () => {
  const max30 = '9'.repeat(30);
  const over31 = '9'.repeat(31);
  assert.equal(isValidWholeVndAmount(max30, { allowZero: false }), true);
  assert.equal(isValidWholeVndAmount('0', { allowZero: true }), true);
  assert.equal(isValidWholeVndAmount('0', { allowZero: false }), false);
  assert.equal(isValidWholeVndAmount(over31, { allowZero: true }), false);

  await withStubbedFetch(async (calls) => {
    await createAdminVoucher({
      code: 'BIGMONEY',
      title: 'Whole VND 30 digits',
      discountType: 'FIXED_AMOUNT',
      discountValue: max30,
      minimumSubtotal: max30,
      globalUsageLimit: '9223372036854775807',
      perCustomerUsageLimit: '9223372036854775807',
    });
    const createWire = calls.at(-1).rawBody;
    assert.match(createWire, new RegExp(`"discountValue":${max30}`));
    assert.match(createWire, new RegExp(`"minimumSubtotal":${max30}`));
    assert.match(createWire, /"globalUsageLimit":9223372036854775807/);

    await updateAdminVoucher(42, {
      discountType: 'PERCENTAGE',
      discountValue: 15,
      maximumDiscount: max30,
      minimumSubtotal: '0',
    });
    const patchWire = calls.at(-1).rawBody;
    assert.match(patchWire, new RegExp(`"maximumDiscount":${max30}`));
    assert.match(patchWire, /"minimumSubtotal":0/);

    // 31-digit money and Java long limit > Long.MAX_VALUE reject cleanly
    await assert.rejects(
      () =>
        createAdminVoucher({
          code: 'TOO_BIG',
          title: 'Too big money',
          discountType: 'FIXED_AMOUNT',
          discountValue: over31,
        }),
      /30 chữ số/,
    );
    await assert.rejects(
      () =>
        createAdminVoucher({
          code: 'BAD_LIMIT',
          title: 'Too big long',
          discountType: 'FIXED_AMOUNT',
          discountValue: '10000',
          globalUsageLimit: '9223372036854775808',
        }),
      /Java long/,
    );

    // Discount-only PATCH (without discountType) must reject unsafe JS integer numbers
    await assert.rejects(
      () => updateAdminVoucher(42, { discountValue: Number('9007199254740993') }),
      /giới hạn số nguyên an toàn/,
    );

    // Discount-only PATCH supports 30-digit whole VND and valid percentage decimals, rejects bad decimals
    await updateAdminVoucher(42, { discountValue: max30 });
    assert.match(calls.at(-1).rawBody, new RegExp(`"discountValue":${max30}`));
    await updateAdminVoucher(42, { discountValue: 12.5 });
    assert.equal(calls.at(-1).rawBody, '{"discountValue":12.5}');
    await updateAdminVoucher(42, { discountValue: '100.00' });
    assert.equal(calls.at(-1).rawBody, '{"discountValue":100}');
    await assert.rejects(() => updateAdminVoucher(42, { discountValue: '12.345' }), /2 chữ số thập phân/);
    await assert.rejects(() => updateAdminVoucher(42, { discountValue: '150.5' }), /\(0, 100\]/);
    await assert.rejects(() => updateAdminVoucher(42, { discountValue: 0.001 }), /2 chữ số thập phân/);
  });

  assert.equal(money(exactJsonNumber('9007199254740993')), '9.007.199.254.740.993₫');
  assert.equal(money(exactJsonNumber('1234567890123456.789')), '1.234.567.890.123.456,789₫');
  assert.equal(formatInteger(exactJsonNumber('9007199254740993')), '9.007.199.254.740.993');
});

test('formatAdminError preserves specific voucher/catalog details, marks concurrent conflicts stale, and bounds localDatetimeInputToIso', async () => {
  const vNotFound = formatAdminError(
    new ApiError(404, 'Voucher definition not found', { code: 'ADMIN_VOUCHER_ERROR', detail: 'Voucher definition not found' }),
  );
  assert.match(vNotFound.message, /Không tìm thấy voucher/);

  const vDup = formatAdminError(
    new ApiError(409, 'Voucher code already exists', { code: 'ADMIN_VOUCHER_ERROR', detail: 'Voucher code already exists' }),
  );
  assert.match(vDup.message, /Mã voucher đã tồn tại/);

  const vGrantDup = formatAdminError(
    new ApiError(409, 'Customer already has a voucher grant', { code: 'ADMIN_VOUCHER_ERROR', detail: 'Customer already has a voucher grant' }),
  );
  assert.match(vGrantDup.message, /đã được cấp voucher/);

  const vFrozenDraft = formatAdminError(
    new ApiError(409, 'Only title, description and claimableByCode may change after issuance or redemption', {
      code: 'ADMIN_VOUCHER_ERROR',
      detail: 'Only title, description and claimableByCode may change after issuance or redemption',
    }),
  );
  assert.match(vFrozenDraft.message, /quyền nhập mã/);

  const vFrozenMain = formatAdminError(
    new ApiError(409, 'Only title and description may change after issuance or redemption', {
      code: 'ADMIN_VOUCHER_ERROR',
      detail: 'Only title and description may change after issuance or redemption',
    }),
  );
  assert.match(vFrozenMain.message, /tiêu đề và mô tả/);

  const concurrent = formatAdminError(
    new ApiError(409, 'Concurrent conflict', { code: 'CATALOG_CONCURRENT_CONFLICT' }),
  );
  assert.equal(concurrent.isStale, true);

  const archivedEdit = formatAdminError(
    new ApiError(409, 'Restore the product before editing', {
      code: 'CATALOG_INVALID_TRANSITION',
      detail: 'Restore the product before editing',
    }),
  );
  assert.ok(archivedEdit.details.includes('Restore the product before editing'));

  const invMissing = formatAdminError(
    new ApiError(404, 'Not found', { code: 'INVENTORY_NOT_FOUND' }),
  );
  assert.match(invMissing.message, /Không tìm thấy biến thể tồn kho/);

  // localDatetimeInputToIso rejects years outside backend [0001, 9999] instant range
  assert.equal(localDatetimeInputToIso('+010000-01-02T00:00'), null);
  assert.equal(localDatetimeInputToIso('0000-01-01T00:00'), null);

  // listAllAdminTaxonomy deduplicates overlapping IDs across concurrent pages
  let pageCall = 0;
  const deduped = await listAllAdminTaxonomy(async ({ page }) => {
    pageCall += 1;
    if (page === 0) {
      return {
        items: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
        totalPages: 2,
        taxonomyVersion: '7',
      };
    }
    return {
      items: [{ id: 'b', name: 'B-updated' }, { id: 'c', name: 'C' }],
      totalPages: 2,
      taxonomyVersion: '8',
    };
  });
  assert.equal(pageCall, 2);
  assert.equal(deduped.items.length, 3);
  assert.equal(deduped.items.find((i) => i.id === 'b').name, 'B-updated');
  assert.equal(deduped.taxonomyVersion, '8');
});

test('adminCancellationRequests APIs enforce strict empty-body approve, optional reject reason, and status filtering', async () => {
  await withStubbedFetch(async (calls) => {
    await listAdminCancellationRequests({ status: 'requested', page: 0, size: 20 });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/order-cancellation-requests');
    assert.equal(call.searchParams.get('status'), 'REQUESTED');

    await listAdminCancellationRequests({ status: 'INVALID', page: 1, size: 10 });
    call = calls.at(-1);
    assert.equal(call.searchParams.get('status'), null);
    assert.equal(call.searchParams.get('page'), '1');

    await getAdminCancellationRequest('9007199254740993');
    call = calls.at(-1);
    assert.equal(call.pathname, '/api/admin/order-cancellation-requests/9007199254740993');

    await approveAdminCancellationRequest(15);
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/order-cancellation-requests/15/approve');
    assert.equal(call.rawBody, null);

    await rejectAdminCancellationRequest(15, { reason: '   ' });
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/order-cancellation-requests/15/reject');
    assert.equal(call.rawBody, null);

    await rejectAdminCancellationRequest(15, { reason: '  Đã đóng gói giao hàng  ' });
    call = calls.at(-1);
    assert.deepEqual(call.body, { reason: 'Đã đóng gói giao hàng' });

    await assert.rejects(() => approveAdminCancellationRequest('abc'), /không hợp lệ/);
    await assert.rejects(
      () => rejectAdminCancellationRequest(15, { reason: 'bad\u0000text' }),
      /NUL/,
    );
  });
});

test('adminPoints APIs and pendingCashOutCommands enforce Idempotency-Key, exact long amounts, and retry safety', async () => {
  await withStubbedFetch(async (calls) => {
    await getAdminCustomerPoints('9007199254740993', { page: 0, size: 10 });
    let call = calls.at(-1);
    assert.equal(call.method, 'GET');
    assert.equal(call.pathname, '/api/admin/users/9007199254740993/points');
    assert.equal(call.searchParams.get('size'), '10');

    const key = createCashOutIdempotencyKey();
    assert.match(key, /^[A-Za-z0-9_-]{16,128}$/);

    await cashOutAdminCustomerPoints('9007199254740993', {
      amountVnd: '9007199254740993',
      note: '  Chi tiền mặt quầy Q1  ',
      idempotencyKey: key,
    });
    call = calls.at(-1);
    assert.equal(call.method, 'POST');
    assert.equal(call.pathname, '/api/admin/users/9007199254740993/points/cash-out');
    assert.equal(call.headers['Idempotency-Key'], key);
    assert.equal(call.rawBody, '{"amountVnd":9007199254740993,"note":"Chi tiền mặt quầy Q1"}');

    await assert.rejects(
      () => cashOutAdminCustomerPoints(1, { amountVnd: 1000, note: 'ok', idempotencyKey: 'short' }),
      /Idempotency-Key/,
    );
    await assert.rejects(
      () => cashOutAdminCustomerPoints(1, { amountVnd: 0, note: 'ok', idempotencyKey: key }),
      /nguyên dương/,
    );
    await assert.rejects(
      () => cashOutAdminCustomerPoints(1, { amountVnd: 1000, note: '   ', idempotencyKey: key }),
      /Ghi chú rút tiền/,
    );
  });

  resetAllPendingCashOutCommands();
  const cmd = { idempotencyKey: 'cashout_retry_key_1234', amountVnd: '50000', note: 'Quầy Q1' };
  await assert.rejects(
    () =>
      executePendingCashOutCommand({
        generation: 1,
        userId: '20',
        command: cmd,
        executor: async () => {
          throw new ApiError(503, 'Service unavailable', null);
        },
      }),
    /Service unavailable/,
  );
  assert.equal(getPendingCashOutCommand(1, '20')?.status, 'uncertain');
  await assert.rejects(
    () =>
      executePendingCashOutCommand({
        generation: 1,
        userId: '20',
        command: { ...cmd, idempotencyKey: 'cashout_other_key_9999' },
        executor: async () => ({ id: 1 }),
      }),
    /Idempotency-Key/,
  );

  // Replay with same key succeeds and settles
  const result = await executePendingCashOutCommand({
    generation: 1,
    userId: '20',
    command: cmd,
    executor: async () => ({ id: 99, amountVnd: -50000 }),
  });
  assert.equal(result.id, 99);
  assert.equal(getPendingCashOutCommand(1, '20'), null);
  assert.equal(getPendingCashOutSuccess(1, '20')?.idempotencyKey, cmd.idempotencyKey);
  assert.equal(clearPendingCashOutSuccess(1, '20', cmd.idempotencyKey), true);
  assert.equal(clearPendingCashOutSuccess(1, '20', cmd.idempotencyKey), false);

  // Definite 409 error clears pending command and records definite error
  await assert.rejects(
    () =>
      executePendingCashOutCommand({
        generation: 1,
        userId: '20',
        command: { ...cmd, idempotencyKey: 'cashout_definite_err_1' },
        executor: async () => {
          throw new ApiError(409, 'Insufficient points', { code: 'INSUFFICIENT_POINTS' });
        },
      }),
    /Insufficient points/,
  );
  assert.equal(getPendingCashOutCommand(1, '20'), null);
  assert.equal(getPendingCashOutDefiniteError(1, '20')?.error?.code, 'INSUFFICIENT_POINTS');

  clearPendingCashOutCommandsForOtherGenerations(2);
  assert.equal(getPendingCashOutDefiniteError(1, '20'), null);
  assert.equal(abandonPendingCashOutCommand(2, '20'), false);
});

test('sales statistics & CSV export, order VNPAY guards, voucher categoryId, and store settings shipping/payment contracts', async () => {
  const originalFetch = globalThis.fetch;
  tokens.clear();
  tokens.setAccess('admin-jwt-token');
  const seenUrls = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    seenUrls.push(parsed);
    if (parsed.pathname === '/api/admin/sales/statistics/export') {
      return new Response('\uFEFFSection,Metric,Value\nSummary,Orders,5\n', {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=UTF-8' }, // intentionally omit Content-Disposition (CORS fallback)
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    await getAdminSalesStatistics({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-16T00:00:00.000Z',
      timezone: 'Asia/Ho_Chi_Minh',
      compare: false,
      sort: 'value',
    });
    const statsUrl = seenUrls.at(-1);
    assert.equal(statsUrl.pathname, '/api/admin/sales/statistics');
    assert.equal(statsUrl.searchParams.get('timezone'), 'Asia/Ho_Chi_Minh');
    assert.equal(statsUrl.searchParams.get('compare'), 'false');

    const exported = await exportAdminSalesStatisticsCsv({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-16T00:00:00.000Z',
      timezone: 'UTC',
      compare: true,
    });
    assert.deepEqual([...new Uint8Array(await exported.blob.slice(0, 3).arrayBuffer())], [239, 187, 191]);
    assert.match(await exported.blob.text(), /Section,Metric,Value/);
    assert.equal(exported.filename, 'sales-statistics-2026-12-01-to-2026-12-15.csv');

    const exportedVn = await exportAdminSalesStatisticsCsv({
      from: '2026-11-30T17:00:00.000Z',
      to: '2026-12-15T17:00:00.000Z',
      timezone: 'Asia/Ho_Chi_Minh',
      compare: false,
    });
    assert.equal(exportedVn.filename, 'sales-statistics-2026-12-01-to-2026-12-15.csv');
  } finally {
    globalThis.fetch = originalFetch;
    tokens.clear();
  }

  // Order allowed actions support PENDING -> CONFIRMED -> SHIPPING -> COMPLETED and direct VNPAY cancel (BE-01, BE-10)
  assert.deepEqual(getOrderAllowedActions('PENDING', 'COD'), {
    canConfirm: true,
    canShip: false,
    canComplete: false,
    canCancel: true,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('CONFIRMED', 'COD'), {
    canConfirm: false,
    canShip: true,
    canComplete: false,
    canCancel: true,
    requiresCancellationReason: false,
  });
  assert.deepEqual(getOrderAllowedActions('CONFIRMED', 'VNPAY'), {
    canConfirm: false,
    canShip: true,
    canComplete: false,
    canCancel: true,
    requiresCancellationReason: true,
  });
  assert.deepEqual(getOrderAllowedActions('SHIPPING', 'VNPAY'), {
    canConfirm: false,
    canShip: false,
    canComplete: true,
    canCancel: false,
    requiresCancellationReason: false,
  });

  // Voucher categoryId in create, patch, and frozen guard
  const catId = '11111111-1111-4111-8111-111111111111';
  assert.deepEqual(
    buildVoucherPatchPayload({ title: 'A', categoryId: '' }, { title: 'A', categoryId: catId }, false),
    { categoryId: catId },
  );
  assert.equal(
    buildVoucherPatchPayload({ title: 'A', categoryId: '' }, { title: 'A', categoryId: catId }, true),
    null,
  );
  await withStubbedFetch(async (calls) => {
    await createAdminVoucher({
      code: 'LAPTOP50',
      title: 'Laptop',
      discountType: 'FIXED_AMOUNT',
      discountValue: 50000,
      categoryId: catId,
      claimableByCode: true,
    });
    assert.equal(calls.at(-1).body.categoryId, catId);
    assert.equal(calls.at(-1).body.claimableByCode, true);

    await updateAdminVoucher(7, { categoryId: null });
    assert.deepEqual(calls.at(-1).body, { categoryId: null });

    // Store settings shippingFee & paymentMethods
    await replaceAdminStoreSettings({
      expectedVersion: 2,
      store: { name: 'Chạm Tech', hotline: '1900 1234', email: 'support@chamtech.vn' },
      branches: [],
      banners: [],
      featuredProductIds: [],
      shippingFee: '45000',
      paymentMethods: [
        { code: 'cod', enabled: true },
        { code: 'VNPAY', enabled: false },
      ],
    });
    const settingsBody = calls.at(-1).body;
    assert.equal(settingsBody.shippingFee, 45000);
    assert.deepEqual(settingsBody.paymentMethods, [
      { code: 'COD', enabled: true },
      { code: 'VNPAY', enabled: false },
    ]);

    await assert.rejects(
      () =>
        replaceAdminStoreSettings({
          expectedVersion: 2,
          store: { name: 'Chạm Tech' },
          branches: [],
          banners: [],
          featuredProductIds: [],
          shippingFee: 10_000_001,
        }),
      /10\.000\.000/,
    );
  });

  // validateStoreSettingsDraft checks shippingFee & at-least-one payment method enabled
  const badShipping = validateStoreSettingsDraft({
    store: { name: 'Chạm Tech' },
    branches: [],
    banners: [],
    featuredProductIds: [],
    shippingFee: '10000001',
    paymentMethods: [{ code: 'COD', enabled: false }],
  });
  assert.equal(badShipping.valid, false);
  assert.ok(badShipping.errors.some((e) => /10\.000\.000/.test(e)));
  assert.ok(badShipping.errors.some((e) => /ít nhất một phương thức thanh toán đang bật/.test(e)));
});

test('interrupted cash-out and stock responses stay retryable', async () => {
  const original = globalThis.fetch;
  try {
    for (const body of ['{"id":', '{}', '']) {
      globalThis.fetch = async () => new Response(body);
      await assert.rejects(cashOutAdminCustomerPoints(1, {
        amountVnd: '1000', note: 'test', idempotencyKey: createCashOutIdempotencyKey(),
      }), { status: 502 });
      for (const submit of [correctAdminInventory, replenishAdminInventory]) {
        await assert.rejects(submit('variant', { delta: '1', reason: 'test' }), { status: 502 });
      }
    }
  } finally {
    globalThis.fetch = original;
  }
});
