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
  getProductDetail.mockImplementation(async id => ({ name: id, variants: [] }));
});

const events = (...ids) => ids.map(productId => ({ productId }));

it('keeps the newest view across pages, skips missing products and preserves leftovers', async () => {
  api.get.mockResolvedValueOnce({ items: events('gone', 'A', 'A'), totalPages: 2 })
    .mockResolvedValueOnce({ items: events('A', 'B', 'C'), totalPages: 2 });
  getProductDetail.mockRejectedValueOnce({ status: 404 });
  const signal = new AbortController().signal;
  const first = await loadRecent({ signal }, 2);
  expect(first.cards.map(card => card.id)).toEqual(['A', 'B']);
  const last = await loadRecent({ signal, pageParam: first.next }, 2);
  expect(last.cards.map(card => card.id)).toEqual(['C']);
  expect(last.next).toBeUndefined();
  expect(getProductDetail).toHaveBeenCalledTimes(4);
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
  api.get.mockResolvedValue({ items: events('A', 'B', 'C', 'D', 'E', 'F'), totalPages: 1 });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <AuthContext.Provider value={{ status: 'authenticated' }}><HistoryMenu authenticated /></AuthContext.Provider>
  </QueryClientProvider></MemoryRouter>);
  expect(api.get).not.toHaveBeenCalled();
  const button = screen.getByRole('button');
  fireEvent.click(button);
  expect(await screen.findByText('E')).toBeInTheDocument();
  expect(getProductDetail).toHaveBeenCalledTimes(5);
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(screen.queryByText('E')).toBeNull();
});
