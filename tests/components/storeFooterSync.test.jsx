import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '../../src/api/client';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import { authenticatedAuthValue } from '../mocks/authFixtures.js';
import StorefrontFooter from '../../src/features/customer/storefront/StorefrontFooter';
import AuthFooter from '../../src/features/customer/auth/AuthFooter';
import StoreFooter from '../../src/components/StoreFooter';
import AccountSidebar from '../../src/features/customer/account/AccountSidebar';
import CheckoutTrust from '../../src/features/customer/checkout/CheckoutTrust';
import { toMailtoHref, toTelHref } from '../../src/hooks/useStoreInfo';

vi.mock('../../src/api/client', () => ({ api: { get: vi.fn() } }));
vi.mock('../../src/features/customer/account/useLogoutConfirmation', () => ({
  default: () => ({ requestLogout: vi.fn() }),
}));

function renderWithProviders(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={authenticatedAuthValue}>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const configuredStore = {
  store: {
    name: 'Chạm Tech QA',
    hotline: '1900 8888',
    email: 'support@chamtech.vn',
  },
  branches: [
    {
      name: 'QA Chi nhánh Hà Nội',
      address: '123 Cầu Giấy, Hà Nội',
      phone: '024 1234 5678',
      openingHours: '08:30 – 21:30',
    },
    {
      name: 'E2E Chi nhánh TP.HCM',
      address: '456 Quận 1, TP.HCM',
      phone: '028 9876 5432',
      openingHours: '09:00 – 21:00',
    },
  ],
  shippingFee: 30000,
};

beforeEach(() => {
  api.get.mockReset();
});

describe('Store settings footer & contact sync (Issue #23)', () => {
  it('normalizes phone numbers to tel: links and validates mailto: links', () => {
    expect(toTelHref('1900 8888')).toBe('tel:19008888');
    expect(toTelHref('+84 28 9876 5432')).toBe('tel:+842898765432');
    expect(toTelHref('12+34')).toBe('tel:1234');
    expect(toTelHref('+')).toBeNull();
    expect(toTelHref('---')).toBeNull();
    expect(toTelHref('   ')).toBeNull();
    expect(toTelHref(null)).toBeNull();
    expect(toMailtoHref('support@chamtech.vn')).toBe('mailto:support@chamtech.vn');
    expect(toMailtoHref('support@chamtech.vn?subject=x')).toBeNull();
    expect(toMailtoHref('bad email')).toBeNull();
    expect(toMailtoHref('')).toBeNull();
  });

  it('syncs hotline, email, store name, and active branches to StorefrontFooter', async () => {
    api.get.mockResolvedValueOnce(configuredStore);
    renderWithProviders(<StorefrontFooter />);

    const hotlineLink = await screen.findByRole('link', { name: '1900 8888' });
    expect(hotlineLink).toHaveAttribute('href', 'tel:19008888');
    expect(api.get).toHaveBeenCalledWith(
      '/api/store',
      undefined,
      expect.objectContaining({ auth: false }),
    );
    expect(screen.getByRole('heading', { name: 'Liên hệ Chạm Tech QA' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'support@chamtech.vn' })).toHaveAttribute(
      'href',
      'mailto:support@chamtech.vn',
    );
    expect(screen.getByRole('heading', { name: 'Hệ thống cửa hàng' })).toBeInTheDocument();
    expect(screen.getByText('QA Chi nhánh Hà Nội')).toBeInTheDocument();
    expect(screen.getByText('123 Cầu Giấy, Hà Nội')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '024 1234 5678' })).toHaveAttribute(
      'href',
      'tel:02412345678',
    );
    expect(screen.getByText('08:30 – 21:30')).toBeInTheDocument();
    expect(screen.getByText('E2E Chi nhánh TP.HCM')).toBeInTheDocument();
    expect(screen.queryByText(/1800 6868/)).toBeNull();
  });

  it('syncs hotline and hides hardcoded 1800 6868 in AuthFooter (/login)', async () => {
    api.get.mockResolvedValueOnce(configuredStore);
    renderWithProviders(<AuthFooter />);

    const hotlineLink = await screen.findByRole('link', { name: '1900 8888' });
    expect(hotlineLink).toHaveAttribute('href', 'tel:19008888');
    expect(hotlineLink).toHaveClass('auth-layout__hotline');
    expect(screen.queryByText(/1800 6868/)).toBeNull();
    expect(screen.getByRole('link', { name: 'support@chamtech.vn' })).toHaveAttribute(
      'href',
      'mailto:support@chamtech.vn',
    );
    expect(screen.getByText(/2 chi nhánh: QA Chi nhánh Hà Nội, E2E Chi nhánh TP.HCM/)).toBeInTheDocument();
    expect(screen.getByText(/© \d{4} Chạm Tech QA/)).toBeInTheDocument();
  });

  it('syncs hotline in StoreFooter', async () => {
    api.get.mockResolvedValueOnce(configuredStore);
    renderWithProviders(<StoreFooter />);

    const hotlineLink = await screen.findByRole('link', { name: '1900 8888' });
    expect(hotlineLink).toHaveAttribute('href', 'tel:19008888');
    expect(screen.getByRole('link', { name: 'support@chamtech.vn' })).toHaveAttribute(
      'href',
      'mailto:support@chamtech.vn',
    );
    expect(screen.queryByText(/1800 6868/)).toBeNull();
    expect(screen.getByText(/2 chi nhánh:/)).toBeInTheDocument();
  });

  it('handles branches missing a name cleanly without count mismatch', async () => {
    api.get.mockResolvedValueOnce({
      store: { name: 'Chạm Tech', hotline: '1900 8888', email: '' },
      branches: [
        { name: 'Chi nhánh A', address: 'Đường A', phone: '', openingHours: '' },
        { name: '   ', address: 'Đường B', phone: '028 1111 2222', openingHours: '' },
      ],
      shippingFee: 0,
    });
    renderWithProviders(<AuthFooter />);

    await screen.findByRole('link', { name: '1900 8888' });
    expect(screen.getByText('1 chi nhánh: Chi nhánh A')).toBeInTheDocument();
  });

  it('syncs hotline and opening hours in AccountSidebar without hardcoded 1800 6868', async () => {
    api.get.mockResolvedValueOnce(configuredStore);
    renderWithProviders(<AccountSidebar />);

    const hotlineLink = await screen.findByRole('link', { name: '1900 8888' });
    expect(hotlineLink).toHaveAttribute('href', 'tel:19008888');
    expect(screen.getByText('08:30 – 21:30')).toBeInTheDocument();
    expect(screen.queryByText(/1800 6868/)).toBeNull();
  });

  it('syncs hotline and opening hours in CheckoutTrust without hardcoded 1800 6868', async () => {
    api.get.mockResolvedValueOnce(configuredStore);
    renderWithProviders(<CheckoutTrust />);

    const hotlineLink = await screen.findByRole('link', { name: '1900 8888' });
    expect(hotlineLink).toHaveAttribute('href', 'tel:19008888');
    expect(screen.getByText('Hỗ trợ: 08:30 – 21:30')).toBeInTheDocument();
    expect(screen.queryByText(/1800 6868/)).toBeNull();
  });

  it('does not show hardcoded 1800 6868 when saved hotline is empty', async () => {
    api.get.mockResolvedValueOnce({
      store: { name: 'Chạm Tech', hotline: '  ', email: null },
      branches: [],
      shippingFee: 0,
    });
    renderWithProviders(<AuthFooter />);

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('heading', { name: 'Liên hệ Chạm Tech' })).toBeInTheDocument();
    expect(screen.queryByText(/1800 6868/)).toBeNull();
  });

  it('handles GET /api/store failure gracefully without hardcoded 1800 6868', async () => {
    api.get.mockRejectedValueOnce(new Error('Network error'));
    renderWithProviders(<StorefrontFooter />);

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('heading', { name: 'Liên hệ Chạm Tech' })).toBeInTheDocument();
    expect(screen.getByText('Hỗ trợ thông tin sản phẩm và đơn hàng')).toBeInTheDocument();
    expect(screen.queryByText(/1800 6868/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Hệ thống cửa hàng' })).toBeNull();
  });
});
