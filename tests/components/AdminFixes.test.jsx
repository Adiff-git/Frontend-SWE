import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { makeAuthValue } from '../mocks/authFixtures.js';
import { LiveAdminContext } from '../../src/features/admin/live/liveAdminContext.js';
import { resetAllPendingCashOutCommands } from '../../src/features/admin/live/pendingCashOutCommands.js';
import LiveCustomersScreen from '../../src/features/admin/live/LiveCustomersScreen.jsx';

vi.mock('../../src/api/adminCustomers', () => ({
  listAdminCustomers: vi.fn(),
  getAdminCustomer: vi.fn(),
  suspendAdminCustomer: vi.fn(),
  reactivateAdminCustomer: vi.fn(),
}));

vi.mock('../../src/api/adminOrders', () => ({
  listAdminOrders: vi.fn().mockResolvedValue({ items: [], totalElements: 0, page: 0, size: 10, totalPages: 0 }),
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
import { getAdminCustomerPoints, cashOutAdminCustomerPoints } from '../../src/api/adminPoints';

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

});
