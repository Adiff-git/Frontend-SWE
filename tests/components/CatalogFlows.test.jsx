import { brands, laptopFilters } from '../mocks/catalogFilters';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { guestAuthValue } from '../mocks/authFixtures.js';
import Header from '../../src/components/Header.jsx';
import CategoryPage from '../../src/features/customer/category/CategoryPage.jsx';
import SimilarProducts from '../../src/features/customer/product-detail/SimilarProducts.jsx';
import { api } from '../../src/api/client.js';

vi.mock('../../src/features/customer/account/useLogoutConfirmation', () => ({ default: () => ({}) }));
afterEach(() => vi.restoreAllMocks());

const phone = { id: 's24', name: 'Galaxy S24', displayPrice: { amount: '9000000' } };
const laptop = { id: 'l1', name: 'Laptop Pro', displayPrice: { amount: '15000000' } };

function DetailDestination() {
  const navigate = useNavigate();
  const { id } = useParams();
  return <button onClick={() => navigate(-1)}>Back from {id}</button>;
}

function catalog(results, url = '/products') {
  const list = vi.fn(results);
  vi.spyOn(api, 'get').mockImplementation(async (path, params) => {
    if (path === '/api/categories') return [{ id: 'tech', name: 'Laptop' }];
    if (path === '/api/brands') return brands;
    if (path === '/api/categories/tech/filters') return laptopFilters;
    if (path !== '/api/products') throw new Error(path);
    const items = list(params);
    return Array.isArray(items) ? { items, totalItems: items.length } : items;
  });
  renderWithProviders(
    <Routes>
      <Route path="/products" element={<><Header /><CategoryPage /></>} />
      <Route path="/products/:id" element={<DetailDestination />} />
    </Routes>, { authValue: guestAuthValue, initialEntries: [url] });
  return list;
}

function search(value) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
  fireEvent.submit(screen.getByRole('search'));
}

it.each(['Galaxy S24', 'Điện thoại S24+ & 5G'])('submits the exact query %s and renders matching products', async q => {
  const list = catalog(params => params.q === q ? [phone] : [laptop]);
  await screen.findByText(laptop.name);
  search(q);
  expect(await screen.findByText(phone.name)).toBeVisible();
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q, page: 0 }));
  expect(screen.queryByText(laptop.name)).toBeNull();
});

it('replaces previous cards with an empty result for an unknown name', async () => {
  catalog(({ q }) => q ? [] : [phone]);
  await screen.findByText(phone.name);
  search('unknown-987');
  expect(await screen.findByText(/Không tìm thấy.*unknown-987/)).toBeVisible();
  expect(screen.queryByText(phone.name)).toBeNull();
});

it.each(['', '   '])('returns to the unrestricted catalog for input "%s"', async value => {
  const list = catalog(({ q }) => q ? [phone] : [phone, laptop], '/products?q=Galaxy');
  await screen.findByText(phone.name);
  search(value);
  expect(await screen.findByText(laptop.name)).toBeVisible();
  expect(list.mock.lastCall[0].q).toBeUndefined();
});

it('moves forward and back through the catalog and disables boundary controls', async () => {
  const list = catalog(({ page }) => ({ items: page ? [laptop] : [phone], totalItems: 21 }));
  await screen.findByText(phone.name);
  expect(screen.getByLabelText('Trang trước')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Trang sau'));
  await screen.findByText(laptop.name);
  expect(list.mock.lastCall[0].page).toBe(1);
  expect(screen.getByLabelText('Trang sau')).toBeDisabled();
  fireEvent.click(screen.getByLabelText('Trang trước'));
  await screen.findByText(phone.name);
  expect(list.mock.lastCall[0].page).toBe(0);
});

it('returns from the detail route to the previous search and category', async () => {
  const list = catalog(() => [phone], '/products?q=Galaxy&categoryId=phones');
  fireEvent.click(await screen.findByText(phone.name));
  fireEvent.click(await screen.findByText('Back from s24'));
  expect(await screen.findByDisplayValue('Galaxy')).toBeVisible();
  await screen.findByText(phone.name);
  expect(list.mock.lastCall[0]).toMatchObject({ categoryId: 'phones', q: 'Galaxy' });
});

it('clamps a minimum price above the maximum before sending the request', async () => {
  const list = catalog(() => [laptop]);
  await screen.findByText(laptop.name);
  fireEvent.change(screen.getByLabelText('Giá cao nhất'), { target: { value: '10000000' } });
  const min = screen.getByLabelText('Giá thấp nhất');
  fireEvent.change(min, { target: { value: '15000000' } });
  expect(min.value).toBe('10000000');
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  await screen.findByText(laptop.name);
  expect(list.mock.lastCall[0]).toMatchObject({ minPrice: '10000000', maxPrice: '10000000' });
});

it('combines minimum RAM and screen size in one category request', async () => {
  const list = catalog(() => [laptop], '/products?categoryId=tech');
  fireEvent.change(await screen.findByLabelText('RAM tối thiểu'), { target: { value: '16' } });
  fireEvent.change(screen.getByLabelText('Màn hình tối thiểu'), { target: { value: '13' } });
  fireEvent.change(screen.getByLabelText('Màn hình tối đa'), { target: { value: '15' } });
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  await screen.findByText(laptop.name);
  expect(JSON.parse(list.mock.lastCall[0].specFilters)).toEqual([
    { key: 'physical_ram', alternatives: [{ op: 'gte', value: 16, unit: 'GB' }] },
    { key: 'display_diagonal', alternatives: [{ op: 'between', min: 13, max: 15, unit: 'inch' }] },
  ]);
});

it('recovers from an empty brand and price combination by clearing filters', async () => {
  catalog(({ brandId, maxPrice }) => brandId && maxPrice ? [] : [laptop]);
  await screen.findByText(laptop.name);
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Dell' }));
  fireEvent.change(screen.getByLabelText('Giá cao nhất'), { target: { value: '5000000' } });
  fireEvent.click(screen.getByText('Áp dụng bộ lọc'));
  await screen.findByText(/Hãy thử bỏ bớt bộ lọc/);
  expect(screen.queryByText(laptop.name)).toBeNull();
  fireEvent.click(screen.getByText('Xoá tất cả'));
  expect(await screen.findByText(laptop.name)).toBeVisible();
});

it('requests both price directions and displays the returned prices in order', async () => {
  const list = catalog(({ sort }) => ({
    'price-asc': [phone, laptop], 'price-desc': [laptop, phone],
  })[sort] ?? [phone]);
  await screen.findByText(phone.name);
  for (const [value, direction, prices] of [
    ['price-low', 'price-asc', ['9.000.000₫', '15.000.000₫']],
    ['price-high', 'price-desc', ['15.000.000₫', '9.000.000₫']],
  ]) {
    fireEvent.change(screen.getByLabelText('Sắp xếp sản phẩm'), { target: { value } });
    await screen.findByText(laptop.name);
    expect(list.mock.lastCall[0].sort).toBe(direction);
    expect(screen.getAllByText(/^(9|15)\.000\.000₫$/).map(el => el.textContent)).toEqual(prices);
  }
});

it('opens the selected similar product detail route', async () => {
  renderWithProviders(<Routes>
    <Route path="/products/current" element={<SimilarProducts products={[{ id: 's24', name: phone.name }]} />} />
    <Route path="/products/:id" element={<DetailDestination />} />
  </Routes>, { initialEntries: ['/products/current'], authValue: guestAuthValue });
  fireEvent.click(screen.getByText(phone.name));
  expect(await screen.findByText('Back from s24')).toBeVisible();
});
