import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProductCard from '../../src/features/customer/products/ProductCard.jsx';
import { toProductCard } from '../../src/features/customer/storefront/storefrontApi.js';
import { toCandidate } from '../../src/features/customer/comparison/comparisonMapper.js';
import { api } from '../../src/api/client.js';
import { getCategoryProducts } from '../../src/features/customer/category/categoryApi.js';
import { initialCategoryFilters } from '../../src/features/customer/category/categoryDefault.js';
import { listProductsByCategory } from '../../src/features/customer/comparison/comparisonApi.js';

afterEach(() => vi.restoreAllMocks());

it('keeps category filters, sorting and zero-based paging on the public listing', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ items: [], totalItems: 31 });
  const result = await getCategoryProducts({
    categoryId: 'phones',
    filters: { ...initialCategoryFilters, brands: ['a'], minPrice: 20000000, minRam: 8 },
    sort: 'price-low',
    page: 2,
  });
  expect(get).toHaveBeenCalledWith('/api/products', {
    categoryId: 'phones',
    brandId: ['a'],
    minPrice: '20000000',
    maxPrice: undefined,
    specFilters: JSON.stringify([{ key: 'physical_ram', alternatives: [{ op: 'gte', value: 8, unit: 'GB' }] }]),
    sort: 'price-asc',
    page: 1,
    size: 20,
  }, { auth: false, signal: undefined });
  expect(result).toEqual({ items: [], total: 31 });
});

it('keeps comparison results raw and combines cancellation with the timeout', async () => {
  const payload = { items: [{ id: 'p' }] };
  const get = vi.spyOn(api, 'get').mockResolvedValue(payload);
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const controller = new AbortController();
  expect(await listProductsByCategory('phones', { signal: controller.signal })).toBe(payload);
  expect(timeout).toHaveBeenCalledWith(15000);
  expect(get).toHaveBeenCalledWith('/api/products', { categoryId: 'phones', size: 12 },
    { auth: false, signal: expect.any(AbortSignal) });
  const { signal } = get.mock.calls[0][2];
  expect(signal.aborted).toBe(false);
  controller.abort();
  expect(signal.aborted).toBe(true);
});

it('keeps listing prices and card actions specific to each feature', async () => {
  const item = {
    id: 'p', name: 'Phone', primaryImageUrl: '/phone.jpg', representativeVariantId: 'v',
    availability: { status: 'IN_STOCK' }, displayPrice: { amount: '12000' },
    pricing: { originalPrice: { amount: '14000' } },
  };
  vi.spyOn(api, 'get').mockResolvedValue({ items: [item], totalItems: 1 });
  const category = await getCategoryProducts({ filters: initialCategoryFilters, page: 1 });
  const base = { id: 'p', name: 'Phone', image: '/phone.jpg', inStock: true };
  const card = { ...base, variantId: 'v', status: 'Sẵn hàng' };
  expect(category.items[0]).toEqual({ ...card, price: 12000 });
  expect(toCandidate(item)).toEqual({ ...base, price: 12000, oldPrice: 14000 });
  const product = toProductCard(item);
  expect(product).toEqual({ ...card, price: '12.000₫', brand: '', category: '' });

  const onAdd = vi.fn();
  render(<MemoryRouter><ProductCard product={product} onAddToCart={onAdd} /></MemoryRouter>);
  expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn mua' }));
  expect(onAdd).toHaveBeenCalledWith(product);
});
