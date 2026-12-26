import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api, getAddresses, createAddress, listPaymentMethods, placeOrder } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
  getAddresses: vi.fn(),
  createAddress: vi.fn(),
  listPaymentMethods: vi.fn(),
  placeOrder: vi.fn(),
}));

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal()), api }));
vi.mock('../../src/api/addresses.js', () => ({ getAddresses, createAddress }));
vi.mock('../../src/features/customer/checkout/checkoutApi.js', () => ({ listPaymentMethods, placeOrder }));

const { placeAssistantOrder, AssistantOrderError } = await import('../../src/features/assistant/assistantOrder.js');
const { executePendingAction } = await import('../../src/features/assistant/assistantApi.js');

const cartWith = (items) => ({ items });
const row = (id, variant, quantity = 1) => ({ id, productVariantId: variant, quantity });

beforeEach(() => {
  vi.clearAllMocks();
  getAddresses.mockResolvedValue([
    { id: 5, isDefault: false },
    { id: 6, isDefault: true },
  ]);
  listPaymentMethods.mockResolvedValue([{ id: 1, code: 'COD' }, { id: 2, code: 'VNPAY' }]);
  api.put.mockResolvedValue({});
  placeOrder.mockResolvedValue({ order: { id: 9, orderNumber: 'ORD-9' } });
});

const payload = (extra) => ({
  items: [{ productVariantId: 'new', quantity: 1 }, { productVariantId: 'kept', quantity: 3 }],
  addressId: 6,
  paymentMethodCode: 'COD',
  pointsToUse: 100000,
  ...extra,
});

describe('placeAssistantOrder', () => {
  it('puts exactly the requested items in the cart, selects only them, then places the order', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 2), row(12, 'other')]));
    api.post.mockResolvedValue(cartWith([row(11, 'kept', 2), row(12, 'other'), row(13, 'new')]));
    api.put.mockImplementation(async (path) => (path.endsWith('/quantity')
      ? cartWith([row(11, 'kept', 3), row(12, 'other'), row(13, 'new')]) : {}));

    const outcome = await placeAssistantOrder(payload({ voucher: { walletEntitlementId: 4 } }));

    expect(api.post).toHaveBeenCalledWith('/api/me/cart/items', { productVariantId: 'new', quantity: 1 });
    expect(api.put).toHaveBeenCalledWith('/api/me/cart/items/11/quantity', { quantity: 3 });
    const puts = api.put.mock.calls.map(([path, body]) => `${path} ${JSON.stringify(body)}`);
    expect(puts.indexOf('/api/me/cart/selection {"selected":false}')).toBeGreaterThan(-1);
    expect(puts).toContain('/api/me/cart/items/13/selection {"selected":true}');
    expect(puts).toContain('/api/me/cart/items/11/selection {"selected":true}');
    expect(puts.some((entry) => entry.startsWith('/api/me/cart/items/12/selection'))).toBe(false);
    expect(puts).toContain('/api/me/cart/voucher {"walletEntitlementId":4}');
    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({
      addressId: 6, paymentMethodId: 1, pointsToUse: 100000, idempotencyKey: expect.any(String),
    }));
    expect(outcome).toEqual({ order: { id: 9, orderNumber: 'ORD-9' } });
  });

  it('does not re-add an item already in the cart with the right quantity', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    await placeAssistantOrder({ ...payload(), items: [{ productVariantId: 'kept', quantity: 3 }] });
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalledWith('/api/me/cart/items/11/quantity', expect.anything());
  });

  it('returns the payment session and https link for VNPAY', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    placeOrder.mockResolvedValue({
      paymentId: 77,
      status: 'AWAITING_PAYMENT',
      paymentUrl: 'https://sandbox.vnpayment.vn/pay?x=1',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    const outcome = await placeAssistantOrder({ ...payload({ paymentMethodCode: 'VNPAY' }), items: [{ productVariantId: 'kept', quantity: 3 }] });
    expect(outcome).toEqual({ paymentId: 77, paymentUrl: 'https://sandbox.vnpayment.vn/pay?x=1' });
    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ paymentMethodId: 2 }));
  });

  it('refuses to auto-place anything but COD and touches nothing', async () => {
    await expect(placeAssistantOrder(payload({ paymentMethodCode: 'VNPAY' }), { auto: true }))
      .rejects.toMatchObject({ fallbackToCheckout: true });
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it('uses the saved address the customer picked, not the default', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    await placeAssistantOrder({ ...payload({ addressId: 5 }), items: [{ productVariantId: 'kept', quantity: 3 }] });
    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ addressId: 5 }));
  });

  it('never falls back to the default address when none was chosen', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    await expect(placeAssistantOrder({ ...payload({ addressId: null }), items: [{ productVariantId: 'kept', quantity: 3 }] }))
      .rejects.toMatchObject({ fallbackToCheckout: true });
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it('saves a new address typed in chat and ships the order there', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    createAddress.mockResolvedValue({ id: 42 });
    const newAddress = { recipientName: 'Bình', recipientPhone: '0901234567', addressText: '12 Nguyễn Huệ, Q1' };
    await placeAssistantOrder({ ...payload({ addressId: null, newAddress }), items: [{ productVariantId: 'kept', quantity: 3 }] });
    expect(createAddress).toHaveBeenCalledWith({ ...newAddress, isDefault: false });
    expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ addressId: 42 }));
  });

  it('ignores an incomplete new address instead of guessing', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    const newAddress = { recipientName: 'Bình', recipientPhone: '123', addressText: '12 Nguyễn Huệ' };
    await expect(placeAssistantOrder({ ...payload({ addressId: null, newAddress }), items: [{ productVariantId: 'kept', quantity: 3 }] }))
      .rejects.toMatchObject({ fallbackToCheckout: true });
    expect(createAddress).not.toHaveBeenCalled();
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it('maps backend rejections to a readable message', async () => {
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3)]));
    placeOrder.mockRejectedValue({ body: { code: 'NO_ELIGIBLE_CHECKOUT_ITEMS' } });
    await expect(placeAssistantOrder({ ...payload(), items: [{ productVariantId: 'kept', quantity: 3 }] }))
      .rejects.toThrow('Không có sản phẩm nào đủ điều kiện');
  });
});

describe('executePendingAction PLACE_ORDER', () => {
  const action = { actionType: 'PLACE_ORDER', payload: payload() };

  it('falls back to a prepared checkout page when the customer has no address (manual click)', async () => {
    getAddresses.mockResolvedValue([]);
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3), row(13, 'new')]));
    const outcome = await executePendingAction(action, { useMock: false });
    expect(outcome).toEqual({ navigateTo: '/checkout', state: action.payload });
    expect(api.put).toHaveBeenCalledWith('/api/me/cart/selection', { selected: false });
    expect(placeOrder).not.toHaveBeenCalled();
  });

  it('surfaces the problem instead of navigating during an automatic order', async () => {
    getAddresses.mockResolvedValue([]);
    api.get.mockResolvedValue(cartWith([row(11, 'kept', 3), row(13, 'new')]));
    await expect(executePendingAction(action, { useMock: false, auto: true })).rejects.toBeInstanceOf(AssistantOrderError);
  });

  it('keeps the old behaviour (open checkout) when the proposal carries no items', async () => {
    const legacy = { actionType: 'PLACE_ORDER', payload: { note: 'x' } };
    expect(await executePendingAction(legacy, { useMock: false })).toEqual({ navigateTo: '/checkout', state: legacy.payload });
    expect(placeOrder).not.toHaveBeenCalled();
  });
});
