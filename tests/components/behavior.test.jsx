import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ComparisonPage from '../../src/features/customer/comparison/ComparisonPage';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { api } from '../../src/api/client';
import Header from '../../src/components/Header';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import ProductCard from '../../src/features/customer/products/ProductCard';
import HeroSection from '../../src/features/customer/storefront/HeroSection';
import CategoryPage from '../../src/features/customer/category/CategoryPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LiveStatisticsScreen from '../../src/features/admin/live/LiveStatisticsScreen';

vi.mock('../../src/features/customer/account/useLogoutConfirmation', () => ({ default: () => ({}) }));
vi.mock('../../src/features/customer/cart/useAddToCart', () => ({ default: () => ({ addedProducts: [] }) }));

const customer = { status: 'authenticated', user: { roles: ['ROLE_USER'] } };
const product = { id: 'p', name: 'Phone', variantId: 'v' };
const endpoint = '/api/me/behavior/events';

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname}{search}</output>;
}

function show(content, path = '/', auth = customer) {
  render(<MemoryRouter initialEntries={[path]}><AuthContext.Provider value={auth}>
    {content}<Location />
  </AuthContext.Provider></MemoryRouter>);
}

beforeEach(() => {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.spyOn(api, 'post').mockResolvedValue({});
  vi.spyOn(api, 'get').mockImplementation(async path => path === '/api/categories'
    ? [] : { items: [product], totalItems: 1 });
});

it('refreshes admin click and search totals even when both rankings are empty', async () => {
  const overview = {
    days: 7, from: '2026-12-15T00:00:00Z', to: '2026-12-22T00:00:00Z',
    mostViewedProducts: [], mostClickedProducts: [], popularSearchTerms: [],
  };
  api.get.mockResolvedValueOnce({ ...overview, counts: { PRODUCT_CLICK: 41, SEARCH: 71 } })
    .mockResolvedValueOnce({ ...overview, counts: { PRODUCT_CLICK: 42, SEARCH: 72 } });
  show(<QueryClientProvider client={new QueryClient()}>
    <LiveStatisticsScreen />
  </QueryClientProvider>, '/admin/statistics?tab=behavior', {
    status: 'authenticated', user: { roles: ['ROLE_ADMIN'] },
  });
  expect(await screen.findByText('41')).toBeInTheDocument();
  expect(screen.getByText('71')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
  expect(await screen.findByText('42')).toBeInTheDocument();
  expect(screen.getByText('72')).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(api.get).toHaveBeenLastCalledWith('/api/admin/behavior/overview', { days: 7 }, expect.anything());
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('counts comparison searches after typing settles, including a repeat after clearing', async () => {
  vi.useFakeTimers();
  show(<QueryClientProvider client={new QueryClient()}>
    <ComparisonPage />
  </QueryClientProvider>, '/compare');
  const type = value => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
  const advance = ms => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  type('Ph');
  await advance(250);
  type('  Phone   12 ');
  await advance(399);
  expect(api.post).not.toHaveBeenCalled();
  await advance(1);
  expect(api.post).toHaveBeenCalledWith(endpoint, {
    eventType: 'SEARCH', searchQuery: 'Phone 12', clientEventId: expect.any(String),
  });
  type('Phone 12');
  await advance(400);
  type('');
  await advance(400);
  expect(api.post).toHaveBeenCalledTimes(1);
  type('Phone 12');
  await advance(400);
  expect(api.post).toHaveBeenCalledTimes(2);
});

it('tracks only explicit nonempty search submissions and preserves navigation on failure', () => {
  api.post.mockRejectedValue(new Error('offline'));
  show(<Header />, '/products?q=old');
  const submit = value => {
    fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
    fireEvent.submit(screen.getByRole('search'));
  };
  submit('   ');
  expect(api.post).not.toHaveBeenCalled();
  submit('  Phone 12  ');
  expect(screen.getByText('/products?q=Phone%2012')).toBeInTheDocument();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith(endpoint, {
    eventType: 'SEARCH', searchQuery: 'Phone 12', clientEventId: expect.any(String),
  });
  submit('Phone 12');
  expect(api.post.mock.calls[1][1].clientEventId).not.toBe(api.post.mock.calls[0][1].clientEventId);
});

it.each([
  ['/products?q=phone&categoryId=phones', 'SEARCH_RESULTS'],
  ['/products?categoryId=phones', 'CATEGORY_LIST'],
  ['/products', 'PRODUCT_LIST'],
])('records a single product click from %s', async (path, sourceContext) => {
  show(<CategoryPage />, path);
  const link = await screen.findByText('Phone');
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(link);
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith(endpoint, {
    eventType: 'PRODUCT_CLICK', productId: 'p', sourceContext, clientEventId: expect.any(String),
  });
  expect(screen.getByText('/products/p')).toBeInTheDocument();
});

it('tracks only product banner destinations and keeps the full promotional URL', () => {
  const id = '550e8400-e29b-41d4-a716-446655440000';
  const path = `/products/${id}?campaign=sale#details`;
  show(<HeroSection slides={[
    { title: 'Sale', linkPath: '/products?categoryId=phones' },
    { title: 'Phone', linkPath: path },
  ]} />);
  fireEvent.click(screen.getByRole('link'));
  fireEvent.click(screen.getByRole('button', { name: /Xem banner 2/ }));
  expect(api.post).not.toHaveBeenCalled();
  const link = screen.getByRole('link');
  expect(link).toHaveAttribute('href', path);
  fireEvent.click(link);
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith(endpoint, {
    eventType: 'PRODUCT_CLICK', productId: id, sourceContext: 'OTHER', clientEventId: expect.any(String),
  });
});

it('ignores cart actions and navigates even when click tracking fails', () => {
  api.post.mockRejectedValue(new Error('offline'));
  show(<ProductCard product={product} onAddToCart={vi.fn()} />);
  fireEvent.click(screen.getByRole('button'));
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link'));
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(screen.getByText('/products/p')).toBeInTheDocument();
});

it.each([
  ['guest', { status: 'guest' }],
  ['admin', { status: 'authenticated', user: { roles: ['ROLE_USER', 'ROLE_ADMIN'] } }],
  ['mock', customer],
])('skips searches and clicks for %s sessions', (mode, auth) => {
  if (mode === 'mock') vi.stubEnv('VITE_USE_MOCKS', 'true');
  show(<><Header /><ProductCard product={product} readOnly /></>, '/products?q=phone', auth);
  fireEvent.submit(screen.getByRole('search'));
  fireEvent.click(screen.getByText('Phone'));
  expect(api.post).not.toHaveBeenCalled();
});
