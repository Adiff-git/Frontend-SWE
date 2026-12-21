import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client';
import { getProductDetail } from '../../src/api/products';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import { loadRecent } from '../../src/features/customer/recently-viewed/recentApi';
import useTrackProductView from '../../src/features/customer/recently-viewed/useTrackProductView';
import HistoryMenu from '../../src/features/customer/recently-viewed/HistoryMenu';

vi.mock('../../src/api/client', () => ({ api: { get: vi.fn(), post: vi.fn() }, assertSession: vi.fn() }));
vi.mock('../../src/api/products', () => ({ getProductDetail: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('VITE_USE_MOCKS', 'false');
});

const items = (...ids) => ids.map(id => ({ product: { id, name: id } }));

it('loads one dedicated request per page without product detail requests', async () => {
  const product = {
    id: 'A', name: 'Phone', primaryImageUrl: '/a.jpg',
    displayPrice: { amount: 12000 }, availability: { status: 'IN_STOCK' },
  };
  api.get.mockResolvedValueOnce({ items: [{ product }], page: 0, totalPages: 2 })
    .mockResolvedValueOnce({ items: items('B'), page: 1, totalPages: 2 });
  const signal = new AbortController().signal;
  const first = await loadRecent({ signal }, 12);
  expect(first.cards[0]).toMatchObject({ id: 'A', image: '/a.jpg', price: '12.000₫', status: 'Còn hàng' });
  expect(first.next).toBe(1);
  const last = await loadRecent({ signal, pageParam: first.next }, 12);
  expect(last.cards[0]).toMatchObject({ id: 'B', price: null, status: '' });
  expect(last.next).toBeUndefined();
  expect(api.get.mock.calls).toEqual([0, 1].map(page => [
    '/api/me/recently-viewed', { page, size: 12 }, { signal },
  ]));
  expect(getProductDetail).not.toHaveBeenCalled();
});

it('tracks only successful signed-in views once and allows revisits', () => {
  function View({ id }) {
    useTrackProductView(id);
    return null;
  }
  const view = (id, status = 'authenticated') => (
    <StrictMode><MemoryRouter><AuthContext.Provider value={{ status }}>
      <View id={id} />
    </AuthContext.Provider></MemoryRouter></StrictMode>
  );
  const { rerender } = render(view('A', 'guest'));
  rerender(view(null));
  expect(api.post).not.toHaveBeenCalled();
  rerender(view('A'));
  rerender(view('A'));
  rerender(view('B'));
  rerender(view('A'));
  expect(api.post.mock.calls.map(call => call[1].productId)).toEqual(['A', 'B', 'A']);
  expect(api.post.mock.calls[0][1].eventType).toBe('PRODUCT_VIEW');
  expect(api.post.mock.calls[0][1].clientEventId).not.toBe(api.post.mock.calls[2][1].clientEventId);
});

it('loads five previews on demand and closes on Escape', async () => {
  api.get.mockResolvedValue({ items: items('A', 'B', 'C', 'D', 'E'), page: 0, totalPages: 2 });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <AuthContext.Provider value={{ status: 'authenticated' }}><HistoryMenu authenticated /></AuthContext.Provider>
  </QueryClientProvider></MemoryRouter>);
  expect(api.get).not.toHaveBeenCalled();
  const button = screen.getByRole('button');
  fireEvent.click(button);
  expect(await screen.findByText('E')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(api.get).toHaveBeenCalledWith('/api/me/recently-viewed', { page: 0, size: 5 }, expect.anything());
  expect(getProductDetail).not.toHaveBeenCalled();
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(screen.queryByText('E')).toBeNull();
});
