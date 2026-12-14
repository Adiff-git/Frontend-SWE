import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from '../../src/features/customer/auth/authContext.js';
import { addCartItem } from '../../src/features/customer/cart/cartApi.js';
import useAddToCart from '../../src/features/customer/cart/useAddToCart.js';

vi.mock('../../src/features/customer/cart/cartApi.js', () => ({ addCartItem: vi.fn() }));

function setup(isAuthenticated) {
  addCartItem.mockReset();
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const auth = { isAuthenticated, user: { id: 'u' }, generation: 7 };
  const { result } = renderHook(() => ({ ...useAddToCart(), location: useLocation() }), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={auth}>
          <MemoryRouter initialEntries={['/category?q=a']}>{children}</MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    ),
  });
  return { result, invalidate };
}

const product = { id: 'p', variantId: 'v' };

it('validates the variant before redirecting guests with the original location', async () => {
  const { result } = setup(false);
  await act(() => result.current.addToCart({}));
  expect(result.current.message).toContain('biến thể');
  const from = result.current.location;
  await act(() => result.current.addToCart(product));
  expect(result.current.location).toMatchObject({ pathname: '/login', state: { from } });
  expect(addCartItem).not.toHaveBeenCalled();
});

it('adds one item per click and tracks each product once', async () => {
  const { result, invalidate } = setup(true);
  await act(() => result.current.addToCart(product));
  await act(() => result.current.addToCart(product));
  expect(addCartItem).toHaveBeenCalledTimes(2);
  expect(addCartItem).toHaveBeenCalledWith({ productVariantId: 'v', quantity: 1 });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cart', 'u', 7] });
  expect(result.current.addedProducts).toEqual(['p']);
});

it('clears pending state and reports failed additions', async () => {
  const { result, invalidate } = setup(true);
  addCartItem.mockRejectedValueOnce({ status: 409, message: 'Conflict' });
  await act(() => result.current.addToCart(product));
  expect(result.current.message).toBe('Conflict');
  expect(result.current.addingProductId).toBeNull();
  expect(result.current.addedProducts).toEqual([]);
  expect(invalidate).not.toHaveBeenCalled();
});
