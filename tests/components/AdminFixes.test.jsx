import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useQueryClient } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { makeAuthValue } from '../mocks/authFixtures.js';
import { LiveAdminContext } from '../../src/features/admin/live/liveAdminContext.js';
import { resetAllPendingCashOutCommands } from '../../src/features/admin/live/pendingCashOutCommands.js';
import LiveCustomersScreen from '../../src/features/admin/live/LiveCustomersScreen.jsx';
import LiveOrdersScreen from '../../src/features/admin/live/LiveOrdersScreen.jsx';
import LiveVouchersScreen from '../../src/features/admin/live/LiveVouchersScreen.jsx';
import LiveSettingsScreen from '../../src/features/admin/live/LiveSettingsScreen.jsx';

vi.mock('../../src/api/adminCustomers', () => ({
  listAdminCustomers: vi.fn(),
  getAdminCustomer: vi.fn(),
  suspendAdminCustomer: vi.fn(),
  reactivateAdminCustomer: vi.fn(),
}));

vi.mock('../../src/api/adminOrders', () => ({
  listAdminOrders: vi.fn().mockResolvedValue({ items: [], totalElements: 0, page: 0, size: 10, totalPages: 0 }),
  getAdminOrder: vi.fn(),
  updateAdminOrderStatus: vi.fn(),
}));

vi.mock('../../src/api/adminPoints', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAdminCustomerPoints: vi.fn(),
    cashOutAdminCustomerPoints: vi.fn(),
  };
});

vi.mock('../../src/api/adminStoreSettings', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAdminStoreSettings: vi.fn(),
    replaceAdminStoreSettings: vi.fn(),
    listAdminStoreSettingsRevisions: vi.fn().mockResolvedValue({ items: [], totalElements: 0, page: 0, size: 10, totalPages: 0 }),
  };
});

vi.mock('../../src/api/adminCatalog', () => ({
  listAdminCategories: vi.fn(),
  listAllAdminTaxonomy: vi.fn().mockResolvedValue({ items: [] }),
  listAdminProducts: vi.fn().mockResolvedValue({ items: [], totalElements: 0, page: 0, size: 10, totalPages: 0 }),
}));

import { getAdminCustomer } from '../../src/api/adminCustomers';
import { getAdminOrder, updateAdminOrderStatus } from '../../src/api/adminOrders';
import { getAdminCustomerPoints, cashOutAdminCustomerPoints } from '../../src/api/adminPoints';
import { getAdminStoreSettings, replaceAdminStoreSettings } from '../../src/api/adminStoreSettings';

describe('Admin Live review-fix regression tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAllPendingCashOutCommands();
  });

  it('LiveCustomersScreen formats >53-bit cash-out toast without precision loss and clears 4xx error on close', async () => {
    const user = userEvent.setup();
    const notify = vi.fn();

    getAdminCustomer.mockResolvedValue({
      id: '42',
      username: 'big_wallet_user',
      displayName: 'Khách VIP',
      email: 'vip@example.com',
      phoneNumber: '0901234567',
      status: 'ACTIVE',
      joinedAt: '2026-01-01T00:00:00Z',
    });
    getAdminCustomerPoints.mockResolvedValue({
      balanceVnd: '9007199254740999',
      ledger: { items: [], totalElements: 0, page: 0, size: 10, totalPages: 0 },
    });

    // First attempt returns definite 409 error; second attempt succeeds with >53-bit exact amount
    const conflictErr = Object.assign(new Error('Insufficient points'), { status: 409, code: 'INSUFFICIENT_POINTS' });
    cashOutAdminCustomerPoints
      .mockRejectedValueOnce(conflictErr)
      .mockResolvedValueOnce({
        id: '99',
        type: 'CASH_OUT',
        amountVnd: '-9007199254740993',
        balanceAfterVnd: '6',
        note: 'Rút tại quầy',
        createdAt: '2026-12-16T08:00:00Z',
      });

    renderWithProviders(
      <LiveAdminContext.Provider value={{ notify, notice: null }}>
        <Routes>
          <Route path="/admin/customers/:customerId" element={<LiveCustomersScreen />} />
        </Routes>
      </LiveAdminContext.Provider>,
      {
        initialEntries: ['/admin/customers/42'],
        authValue: makeAuthValue({ generation: 7 }),
      },
    );

    const openBtn = await screen.findByRole('button', { name: /Rút tiền mặt/i });
    await user.click(openBtn);

    await user.type(screen.getByLabelText(/Số tiền rút/i), '9007199254740993');
    await user.type(screen.getByLabelText(/Ghi chú/i), 'Rút tại quầy');
    await user.click(screen.getByRole('button', { name: /Xác nhận rút tiền mặt/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();

    // Closing dialog clears definite 4xx error so reopening starts clean
    await user.click(screen.getByRole('button', { name: /^Đóng$/i }));
    await user.click(screen.getByRole('button', { name: /Rút tiền mặt/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Số tiền rút/i), '9007199254740993');
    await user.type(screen.getByLabelText(/Ghi chú/i), 'Rút tại quầy');
    await user.click(screen.getByRole('button', { name: /Xác nhận rút tiền mặt/i }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith(expect.stringContaining('9.007.199.254.740.993'));
    });
  });

  it('LiveSettingsScreen renders store settings and auto-syncs clean editor on background refetch', async () => {
    const notify = vi.fn();
    let client;
    function ClientProbe() {
      client = useQueryClient();
      return null;
    }
    const baseSettings = {
      version: 4,
      updatedAt: '2026-12-16T08:00:00Z',
      updatedBy: 501,
      store: { name: 'Chạm Tech Cũ', hotline: '19001234', email: 'support@chamtech.vn' },
      branches: [{ name: 'Q1', address: '123 Lê Lợi', phone: '0901234567', openingHours: '8-21h', active: true }],
      banners: [],
      featuredProductIds: [],
      featuredProducts: [],
      shippingFee: 30000,
      paymentMethods: [
        { code: 'COD', name: 'Thanh toán khi nhận hàng', enabled: true, integrationAvailable: true },
        { code: 'VNPAY', name: 'VNPay', enabled: true, integrationAvailable: true },
      ],
    };
    getAdminStoreSettings.mockResolvedValueOnce(baseSettings).mockResolvedValueOnce({
      ...baseSettings,
      version: 5,
      store: { ...baseSettings.store, name: 'Chạm Tech Mới' },
      shippingFee: 25000,
    });

    const user = userEvent.setup();
    renderWithProviders(
      <LiveAdminContext.Provider value={{ notify, notice: null }}>
        <ClientProbe />
        <LiveSettingsScreen />
      </LiveAdminContext.Provider>,
      {
        initialEntries: ['/admin/settings'],
        authValue: makeAuthValue({ generation: 8 }),
      },
    );

    expect(await screen.findByDisplayValue('Chạm Tech Cũ')).toBeInTheDocument();
    expect(screen.getByDisplayValue('30000')).toBeInTheDocument();
    expect(screen.getByText(/Đã đồng bộ phiên bản v4/i)).toBeInTheDocument();

    // Trigger refetch simulating background server update v4 -> v5 while untouched (!isDirty)
    await user.click(screen.getByRole('button', { name: /Tải lại từ máy chủ/i }));
    expect(await screen.findByDisplayValue('Chạm Tech Mới')).toBeInTheDocument();
    expect(screen.getByDisplayValue('25000')).toBeInTheDocument();
    expect(screen.getByText(/Đã đồng bộ phiên bản v5/i)).toBeInTheDocument();
    await user.type(screen.getByDisplayValue('Chạm Tech Mới'), ' XYZ');
    getAdminStoreSettings.mockResolvedValueOnce({ ...baseSettings, version: 6 });
    await user.click(screen.getByRole('button', { name: /Tải lại từ máy chủ/i }));
    expect(await screen.findByText(/Máy chủ hiện có phiên bản mới hơn v6/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Khôi phục bản đã lưu/i }));
    expect(screen.getByText(/Đã đồng bộ phiên bản v6/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lưu cấu hình/i })).toBeDisabled();

    await user.type(screen.getByDisplayValue('Chạm Tech Cũ'), ' v7');
    expect(screen.getByRole('button', { name: /Lưu cấu hình/i })).toBeEnabled();

    const late = Promise.withResolvers();
    const queryKey = ['admin', 'store-settings', 'current', 8];
    getAdminStoreSettings.mockReturnValueOnce(late.promise);
    void client.invalidateQueries({ queryKey });
    await waitFor(() => expect(client.isFetching({ queryKey })).toBe(1));
    replaceAdminStoreSettings.mockResolvedValueOnce({ ...baseSettings, version: 7 });
    await user.click(screen.getByRole('button', { name: /Lưu cấu hình/i }));
    expect(await screen.findByText(/Đã đồng bộ phiên bản v7/i)).toBeInTheDocument();
    await act(async () => late.resolve({ ...baseSettings, version: 6 }));
    expect(client.getQueryData(queryKey).version).toBe(7);
    expect(screen.getByText(/Đã đồng bộ phiên bản v7/i)).toBeInTheDocument();
  });
});

it('shows zero savings when the sample order misses the voucher threshold', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <LiveAdminContext.Provider value={{ notify: vi.fn() }}>
      <LiveVouchersScreen create />
    </LiveAdminContext.Provider>,
  );
  const preview = screen.getByText('Giảm ước tính').nextElementSibling;
  expect(preview).toHaveTextContent('600.000₫');
  const minimum = screen.getByLabelText(/Đơn hàng tối thiểu/i);
  await user.clear(minimum);
  await user.type(minimum, '7000000');
  expect(preview).toHaveTextContent(/^0₫$/);
});

it('LiveSettingsScreen blocks saving when only unconfigured payment methods remain enabled', async () => {
  const user = userEvent.setup();
  getAdminStoreSettings.mockResolvedValueOnce({
    version: 1,
    updatedAt: '2026-12-16T00:00:00Z',
    updatedBy: 1,
    store: { name: 'Chạm Tech', hotline: '19001234', email: 'hello@chamtech.vn' },
    branches: [],
    banners: [],
    featuredProductIds: [],
    featuredProducts: [],
    shippingFee: 30000,
    paymentMethods: [
      { code: 'COD', name: 'Thanh toán khi nhận hàng', enabled: true, integrationAvailable: true },
      { code: 'VNPAY', name: 'VNPay', enabled: false, integrationAvailable: false },
    ],
  });

  renderWithProviders(
    <LiveAdminContext.Provider value={{ notify: vi.fn(), notice: null }}>
      <LiveSettingsScreen />
    </LiveAdminContext.Provider>,
    {
      initialEntries: ['/admin/settings'],
      authValue: makeAuthValue({ generation: 9 }),
    },
  );

  expect(await screen.findByDisplayValue('Chạm Tech')).toBeInTheDocument();
  const checkboxes = screen.getAllByRole('checkbox');
  await user.click(checkboxes[0]); // disable COD
  await user.click(checkboxes[1]); // enable unconfigured VNPAY
  await user.click(screen.getByRole('button', { name: /Lưu cấu hình/i }));

  expect(await screen.findByText(/phương thức thanh toán đã sẵn sàng tích hợp/i)).toBeInTheDocument();
  expect(replaceAdminStoreSettings).not.toHaveBeenCalled();
});

it('LiveOrdersScreen supports PENDING -> CONFIRMED -> SHIPPING progression and requires reason for direct VNPAY cancel', async () => {
  const user = userEvent.setup();
  const notify = vi.fn();

  const orderFixtures = {
    '501': {
      customer: { id: 10, displayName: 'Khách COD' },
      order: {
        id: 501,
        orderNumber: 'ORD-501',
        status: 'PENDING',
        placedAt: '2026-12-16T08:00:00Z',
        items: [],
        merchandiseTotal: { amount: 100000 },
        voucherDiscount: { amount: 0 },
        shippingFee: { amount: 0 },
        payableTotal: { amount: 100000 },
        payment: { method: 'COD', status: 'UNPAID', amountVnd: 100000 },
      },
      transitions: [],
    },
    '502': {
      customer: { id: 11, displayName: 'Khách VNPay' },
      order: {
        id: 502,
        orderNumber: 'ORD-502',
        status: 'CONFIRMED',
        placedAt: '2026-12-16T09:00:00Z',
        items: [],
        merchandiseTotal: { amount: 250000 },
        voucherDiscount: { amount: 0 },
        shippingFee: { amount: 0 },
        payableTotal: { amount: 250000 },
        payment: { method: 'VNPAY', status: 'PAID', amountVnd: 250000 },
      },
      transitions: [],
    },
  };
  getAdminOrder.mockImplementation((id) => Promise.resolve(orderFixtures[String(id)]));
  updateAdminOrderStatus.mockResolvedValue({});

  const { unmount } = renderWithProviders(
    <LiveAdminContext.Provider value={{ notify, notice: null }}>
      <Routes>
        <Route path="/admin/orders/:orderId" element={<LiveOrdersScreen />} />
      </Routes>
    </LiveAdminContext.Provider>,
    {
      initialEntries: ['/admin/orders/501'],
      authValue: makeAuthValue({ generation: 11 }),
    },
  );

  await user.click(await screen.findByRole('button', { name: /Xác nhận đơn hàng/i }));
  await user.click(screen.getByRole('button', { name: /^Xác nhận$/i }));
  await waitFor(() => {
    expect(updateAdminOrderStatus).toHaveBeenCalledWith('501', { status: 'CONFIRMED', reason: undefined });
  });
  unmount();

  renderWithProviders(
    <LiveAdminContext.Provider value={{ notify, notice: null }}>
      <Routes>
        <Route path="/admin/orders/:orderId" element={<LiveOrdersScreen />} />
      </Routes>
    </LiveAdminContext.Provider>,
    {
      initialEntries: ['/admin/orders/502'],
      authValue: makeAuthValue({ generation: 12 }),
    },
  );

  expect(await screen.findByRole('button', { name: /Chuyển sang đang giao/i })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Hủy đơn hàng/i }));
  await user.click(screen.getByRole('button', { name: /Xác nhận hủy đơn/i }));
  expect(await screen.findByText(/Đơn hàng VNPay yêu cầu nhập lý do hủy/i)).toBeInTheDocument();

  await user.type(screen.getByLabelText(/Lý do hủy/i), 'Hết hàng tồn kho');
  await user.click(screen.getByRole('button', { name: /Xác nhận hủy đơn/i }));
  await waitFor(() => {
    expect(updateAdminOrderStatus).toHaveBeenCalledWith('502', {
      status: 'CANCELLED',
      reason: 'Hết hàng tồn kho',
    });
  });
});
