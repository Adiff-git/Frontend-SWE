import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { brands, laptopFilters, screenSpec } from '../mocks/catalogFilters';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import Header from '../../src/components/Header.jsx';
import CategoryPage from '../../src/features/customer/category/CategoryPage.jsx';
import ProductCard from '../../src/features/customer/products/ProductCard.jsx';
import { toProductCard } from '../../src/features/customer/storefront/storefrontApi.js';
import { toCandidate } from '../../src/features/customer/comparison/comparisonMapper.js';
import { api } from '../../src/api/client.js';
import { getCategoryProducts } from '../../src/features/customer/category/categoryApi.js';
import { initialCategoryFilters } from '../../src/features/customer/category/categoryDefault.js';
import { listCandidateProducts } from '../../src/features/customer/comparison/comparisonApi.js';

vi.mock('../../src/hooks/useAuth', () => ({ default: () => ({ status: 'guest' }) }));
vi.mock('../../src/features/customer/account/useLogoutConfirmation', () => ({ default: () => ({}) }));

afterEach(() => vi.restoreAllMocks());

function mount(ui) {
  return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
}

function SearchListing() {
  const navigate = useNavigate();
  return <><Header /><button onClick={() => navigate(-1)}>Back</button><CategoryPage /></>;
}

it('restores search from the URL and keeps it through category and breadcrumb navigation', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (path) => path === '/api/categories'
    ? [{ id: 'tech', name: 'Tech' }, { id: 'phones', name: 'Phones', parentCategoryId: 'tech' }]
    : { items: [], totalItems: 0 });
  mount(<MemoryRouter initialEntries={['/products?q=iphone']}><SearchListing /></MemoryRouter>);
  const input = screen.getByRole('searchbox');
  expect(input.value).toBe('iphone');
  expect(input.maxLength).toBe(256);
  const q = 'Điện thoại S24+ & 5G';
  fireEvent.change(input, { target: { value: ` ${q} ` } });
  fireEvent.submit(screen.getByRole('search'));
  await screen.findByText(`Không tìm thấy sản phẩm phù hợp với “${q}”.`);
  await screen.findByRole('option', { name: 'Tech › Phones' });
  fireEvent.change(screen.getByRole('combobox', { name: /Danh mục/ }), { target: { value: 'phones' } });
  fireEvent.click(await screen.findByRole('link', { name: 'Tech' }));
  expect(get).toHaveBeenCalledWith('/api/products', expect.objectContaining({ q, categoryId: 'tech', page: 0 }), expect.anything());
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '   ' } });
  fireEvent.submit(screen.getByRole('search'));
  await screen.findByText(/Không tìm thấy sản phẩm phù hợp\. Hãy/);
  expect(get.mock.calls.filter(([path]) => path === '/api/products').at(-1)[1].q).toBeUndefined();
  expect(get.mock.calls.filter(([path]) => path === '/api/categories')).toHaveLength(1);
  fireEvent.click(screen.getByText('Back'));
  await screen.findByDisplayValue(q);
  await screen.findByText(`Không tìm thấy sản phẩm phù hợp với “${q}”.`);
});

it('starts unrestricted and clears RAM and price bounds from both controls and requests', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (path) =>
    path === '/api/categories' ? [{ id: 'tech', name: 'Laptop' }] : path.endsWith('/filters') ? laptopFilters : { items: [], totalItems: 0 });
  const latest = () => get.mock.calls.filter(([path]) => path === '/api/products').at(-1)[1];
  const defaults = { minPrice: undefined, maxPrice: undefined, specFilters: undefined };
  mount(<MemoryRouter initialEntries={['/products?categoryId=tech']}><CategoryPage /></MemoryRouter>);
  await screen.findByText('0 áp dụng');
  expect(latest()).toMatchObject(defaults);
  const min = await screen.findByLabelText('Giá thấp nhất');
  const max = screen.getByLabelText('Giá cao nhất');
  const ram = await screen.findByLabelText('RAM tối thiểu');
  expect(screen.queryByRole('checkbox', { name: 'Apple' })).toBeNull();
  fireEvent.change(ram, { target: { value: '16' } });
  fireEvent.change(min, { target: { value: '5000000' } });
  fireEvent.change(max, { target: { value: '10000000' } });
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  expect(latest()).toMatchObject({ minPrice: '5000000', maxPrice: '10000000', specFilters: expect.stringContaining('physical_ram') });
  expect(screen.getByText('2 áp dụng')).toBeTruthy();
  fireEvent.click(screen.getByText('Xoá tất cả'));
  await screen.findByText(/Không tìm thấy sản phẩm phù hợp\. Hãy/);
  expect(latest()).toMatchObject(defaults);
  expect(ram.value).toBe('');
  expect(min.value).toBe('2000000');
  expect(max.value).toBe('11000000');
  expect(screen.getByText('0 áp dụng')).toBeTruthy();
});

it('applies multiple brand IDs, removes one by name and clears the remaining selection', async () => {
  const get = vi.spyOn(api, 'get').mockImplementation(async (path) =>
    path === '/api/categories' ? [] : path === '/api/brands' ? brands : { items: [], totalItems: 0 });
  const latest = () => get.mock.calls.filter(([path]) => path === '/api/products').at(-1)[1];
  mount(<MemoryRouter initialEntries={['/products?q=laptop']}><CategoryPage /></MemoryRouter>);
  const apple = await screen.findByRole('checkbox', { name: 'Apple' });
  const dell = screen.getByRole('checkbox', { name: 'Dell' });
  fireEvent.click(apple);
  fireEvent.click(dell);
  expect(screen.queryByText('Xoá tất cả')).toBeNull();
  expect(latest().brandId).toBeUndefined();
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  expect(latest()).toMatchObject({
    q: 'laptop',
    brandId: ['new-apple', 'new-dell'],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apple' }));
  expect(apple.checked).toBe(false);
  expect(latest().brandId).toEqual(['new-dell']);
  fireEvent.click(screen.getByText('Xoá tất cả'));
  await screen.findByText(/Không tìm thấy sản phẩm phù hợp với/);
  expect(dell.checked).toBe(false);
  expect(screen.queryByText('Xoá tất cả')).toBeNull();
  expect(latest().brandId).toBeUndefined();
});

it('keeps screen filters through name sorting and resets them when switching categories', async () => {
  const categories = [
    { id: 'l', name: 'Laptop' },
    { id: 'gaming', name: 'Gaming', parentCategoryId: 'l' },
    { id: 't', name: 'Tablet' },
    { id: 'p', name: 'Smartphone' },
  ];
  const get = vi.spyOn(api, 'get').mockImplementation(async (path) =>
    path === '/api/categories' ? categories :
      path === '/api/categories/gaming/filters' ? laptopFilters :
      path === '/api/categories/t/filters' ? { specifications: [{ ...screenSpec, minValue: 6 }] } : { items: [], totalItems: 0 });
  const latest = () => get.mock.calls.filter(([path]) => path === '/api/products').at(-1)[1];
  mount(<MemoryRouter initialEntries={['/products?categoryId=gaming']}><CategoryPage /></MemoryRouter>);
  fireEvent.change(await screen.findByLabelText('Màn hình tối thiểu'), { target: { value: '13.5' } });
  fireEvent.change(screen.getByLabelText(/Dòng CPU/), { target: { value: 'Ryzen 7' } });
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  const sort = screen.getByLabelText('Sắp xếp sản phẩm');
  for (const value of ['name-asc', 'name-desc']) {
    fireEvent.change(sort, { target: { value } });
    expect(latest()).toMatchObject({ categoryId: 'gaming', sort: value, page: 0 });
    expect(JSON.parse(latest().specFilters)).toEqual([{
      key: 'display_diagonal',
      alternatives: [{ op: 'gte', value: 13.5, unit: 'inch' }],
    }, {
      key: 'cpu_family', alternatives: [{ op: 'eq', value: 'Ryzen 7' }],
    }]);
  }
  fireEvent.change(screen.getByLabelText(/Danh mục/), { target: { value: 't' } });
  fireEvent.change(await screen.findByLabelText('Màn hình tối đa'), { target: { value: '9' } });
  expect(latest().specFilters).toBeUndefined();
  expect(screen.queryByText('RAM tối thiểu')).toBeNull();
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  expect(JSON.parse(latest().specFilters)[0].alternatives).toEqual([{ op: 'lte', value: 9, unit: 'inch' }]);
  fireEvent.change(screen.getByLabelText(/Danh mục/), { target: { value: 'p' } });
  await screen.findByRole('option', { name: 'Smartphone' });
  expect(screen.queryByText('Màn hình')).toBeNull();
  expect(latest().specFilters).toBeUndefined();
});

it('explains search limits when the server rejects the query', async () => {
  vi.spyOn(api, 'get').mockImplementation(async (path) => {
    if (path === '/api/categories' || path === '/api/brands') return [];
    throw Object.assign(new Error('Invalid query'), { status: 400 });
  });
  mount(<MemoryRouter initialEntries={['/products?q=' + 'word+'.repeat(17)]}><CategoryPage /></MemoryRouter>);
  expect((await screen.findByRole('alert')).textContent).toContain('256 ký tự và 16 từ');
});

it('keeps category filters, sorting and zero-based paging on the public listing', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ items: [], totalItems: 31 });
  const result = await getCategoryProducts({
    q: '  Galaxy S24+  ',
    categoryId: 'phones',
    filters: { ...initialCategoryFilters, brands: ['a'], minPrice: 20000000, specs: { physical_ram: { op: 'gte', value: 8, unit: 'GB' } } },
    sort: 'price-low',
    page: 2,
  });
  expect(get).toHaveBeenCalledWith('/api/products', {
    q: 'Galaxy S24+',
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
  expect(await listCandidateProducts({ categoryId: 'phones', signal: controller.signal })).toBe(payload);
  expect(timeout).toHaveBeenCalledWith(15000);
  expect(get).toHaveBeenCalledWith('/api/products', { categoryId: 'phones', q: undefined, size: 12 },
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
  expect(category.items[0]).toEqual({ ...card, price: 12000, oldPrice: 14000, badge: null });
  expect(toCandidate(item)).toEqual({ ...base, price: 12000, oldPrice: 14000 });
  const product = toProductCard(item);
  expect(product).toEqual({ ...card, price: '12.000₫', oldPrice: '14.000₫', badge: null, category: '' });

  const onAdd = vi.fn();
  mount(<MemoryRouter><ProductCard product={product} onAddToCart={onAdd} /></MemoryRouter>);
  expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p');
  fireEvent.click(screen.getByRole('button', { name: 'Chọn mua' }));
  expect(onAdd).toHaveBeenCalledWith(product);
});

it('shows the effective price, crossed-out original and sale badge on promoted listings', async () => {
  const item = {
    id: 'sale', name: 'Phone', displayPrice: { amount: '15000' },
    pricing: { originalPrice: { amount: '15000' }, effectivePrice: { amount: '12000' }, salePercentage: '20.00' },
  };
  vi.spyOn(api, 'get').mockResolvedValue({ items: [item], totalItems: 1 });
  const category = await getCategoryProducts({ filters: initialCategoryFilters, page: 1 });
  expect(category.items[0]).toMatchObject({ price: 12000, oldPrice: 15000, badge: '-20%' });
  mount(<MemoryRouter><ProductCard product={toProductCard(item)} readOnly /></MemoryRouter>);
  expect(screen.getByText('12.000₫')).toBeInTheDocument();
  expect(screen.getByText('15.000₫').tagName).toBe('DEL');
  expect(screen.getByText('-20%')).toHaveClass('product-card__badge--sale');
});

it('hides promotion details for regular and unpriced products', () => {
  const displayPrice = { amount: 12000 };
  const pricing = { originalPrice: displayPrice, salePercentage: 0 };
  expect(toProductCard({ displayPrice, pricing })).toMatchObject({ price: '12.000₫', oldPrice: null, badge: null });
  expect(toProductCard({})).toMatchObject({ price: null, oldPrice: null, badge: null });
});
