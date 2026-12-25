import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import GuestRoute from '../../src/components/GuestRoute.jsx';
import AuthScreen from '../../src/features/customer/auth/AuthScreen.jsx';
import ProductHero from '../../src/features/customer/product-detail/ProductHero.jsx';
import { toProductHeroView } from '../../src/features/customer/product-detail/productDetailApi.js';
import { authenticatedAuthValue, guestAuthValue, makeAuthValue } from '../mocks/authFixtures.js';
import { makeRawCart, rawProductWithVariants } from '../mocks/cartFixtures.js';

vi.mock('../../src/features/customer/cart/cartApi.js', () => ({
  getCart: vi.fn(),
  addCartItem: vi.fn(),
  updateCartQuantity: vi.fn(),
  changeCartVariant: vi.fn(),
  selectCartItem: vi.fn(),
  selectAllCartItems: vi.fn(),
  removeCartItem: vi.fn(),
  applyCartVoucher: vi.fn(),
  removeCartVoucher: vi.fn(),
  getVoucherWalletPage: vi.fn(),
}));

import * as cartApi from '../../src/features/customer/cart/cartApi.js';

function LocationReadout() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function Harness({ product, initialEntries = ['/products/product-1'] }) {
  const [authState, setAuthState] = useState({
    status: 'guest',
    isAuthenticated: false,
    user: null,
    generation: 0,
    isCompletingAuth: false,
  });

  const authValue = {
    ...guestAuthValue,
    ...authState,
    setCompletingAuth: (value) =>
      setAuthState((prev) => ({ ...prev, isCompletingAuth: value })),
    login: async () => {
      setAuthState((prev) => ({
        ...prev,
        status: 'authenticated',
        isAuthenticated: true,
        user: authenticatedAuthValue.user,
        generation: prev.generation + 1,
      }));
      return { success: true };
    },
  };

  return (
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={initialEntries}>
        <LocationReadout />
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<AuthScreen mode="login" />} />
          </Route>
          <Route
            path="/products/:id"
            element={<ProductHero key={authState.generation} product={product} />}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

function renderWithQueryClient(ui) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Guest-to-login add-to-cart intent preservation (Issue #18)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cartApi.getCart).mockResolvedValue(makeRawCart());
    vi.mocked(cartApi.addCartItem).mockResolvedValue(makeRawCart());
  });

  it('GuestRoute prefers location.state.intent over bare location.state.from when authenticated', () => {
    const intent = '/products/product-1?add=1&variant=00000000-0000-4000-8000-000000000013&quantity=2';
    renderWithQueryClient(
      <AuthContext.Provider value={makeAuthValue({ isCompletingAuth: false })}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/login',
              state: {
                from: { pathname: '/products/product-1', search: '', hash: '' },
                intent,
              },
            },
          ]}
        >
          <Routes>
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<div>Login</div>} />
            </Route>
            <Route path="/products/:id" element={<LocationReadout />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(screen.getByTestId('location')).toHaveTextContent(intent);
  });

  it('preserves selected variant and quantity across guest -> login -> return flow without auto-submitting', async () => {
    const user = userEvent.setup();
    const product = toProductHeroView(rawProductWithVariants);
    const variant2 = product.options[1];

    renderWithQueryClient(<Harness product={product} />);

    // Select Variant 2 and increment quantity to 2 as guest
    const variant2Button = screen.getByRole('button', { name: new RegExp(variant2.storage) });
    await user.click(variant2Button);
    expect(variant2Button).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }));
    expect(screen.getByText('2', { selector: 'output' })).toBeInTheDocument();

    // Click Add to Cart -> redirected to /login
    await user.click(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i }));
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
    expect(cartApi.addCartItem).not.toHaveBeenCalled();

    // Submit login form
    await user.type(screen.getByLabelText(/Email hoặc tên đăng nhập/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu/i), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    // Returned with ?add=1&variant=<V2>&quantity=2 preserved
    const expectedUrl = `/products/product-1?add=1&variant=${variant2.variantId}&quantity=2`;
    expect(await screen.findByText(`SKU: ${variant2.sku}`)).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(expectedUrl);
    expect(screen.getByRole('button', { name: new RegExp(variant2.storage) })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('2', { selector: 'output' })).toBeInTheDocument();
    expect(cartApi.addCartItem).not.toHaveBeenCalled();

    // Explicit click after login submits the preserved variant & quantity
    await user.click(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i }));
    expect(cartApi.addCartItem).toHaveBeenCalledWith({
      productVariantId: variant2.variantId,
      quantity: 2,
    });
  });

  it('preserves selected variant and quantity intent when guest clicks MUA NGAY', async () => {
    const user = userEvent.setup();
    const product = toProductHeroView(rawProductWithVariants);
    const variant2 = product.options[1];

    renderWithQueryClient(<Harness product={product} />);

    await user.click(screen.getByRole('button', { name: new RegExp(variant2.storage) }));
    await user.click(screen.getByRole('button', { name: 'Tăng số lượng' }));
    await user.click(screen.getByRole('button', { name: /MUA NGAY/i }));

    expect(screen.getByTestId('location')).toHaveTextContent('/login');

    await user.type(screen.getByLabelText(/Email hoặc tên đăng nhập/i), 'customer@example.com');
    await user.type(screen.getByLabelText(/^Mật khẩu/i), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    const expectedUrl = `/products/product-1?add=1&variant=${variant2.variantId}&quantity=2`;
    expect(await screen.findByText(`SKU: ${variant2.sku}`)).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(expectedUrl);
    expect(screen.getByText('2', { selector: 'output' })).toBeInTheDocument();
  });
});
