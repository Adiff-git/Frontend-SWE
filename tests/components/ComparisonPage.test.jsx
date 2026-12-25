import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';
import { api } from '../../src/api/client.js';
import ComparisonPage from '../../src/features/customer/comparison/ComparisonPage.jsx';

afterEach(() => vi.restoreAllMocks());

const category = { id: 'phones', name: 'Phones' };
const candidates = ['Alpha', 'Beta', 'Gamma', 'Delta'].map((name, index) => ({
  id: 'abcdef00-0000-4000-8000-00000000000' + index,
  name, primaryImageUrl: '/' + name + '.jpg', displayPrice: { amount: '12000' },
  availability: { status: 'IN_STOCK' },
}));
const [a, b, c, d] = candidates.map(item => item.id);

function openComparison(ids, error) {
  vi.spyOn(api, 'get').mockImplementation(async path => {
    if (path === '/api/categories') return [category, { id: 'tablets', name: 'Tablets' }];
    if (path === '/api/products') return { items: candidates, totalItems: candidates.length };
    return { category };
  });
  const post = vi.spyOn(api, 'post').mockImplementation(async (_, { items }) => ({
    products: items.map(({ productId }) => {
      const item = candidates.find(x => x.id === productId);
      return { ...item, productId, category, sellingPrice: item.displayPrice, originalPrice: item.displayPrice };
    }),
    attributes: [{ label: 'RAM', values: [{ amount: 8, unit: 'GB' }, { amount: 16, unit: 'GB' }, null] }],
  }));
  if (error) post.mockRejectedValueOnce(error);
  renderWithProviders(<ComparisonPage />, { initialEntries: ['/compare?ids=' + ids.join(',')] });
  return post;
}

const table = count => screen.findByRole('region', { name: 'Bảng so sánh ' + count + ' sản phẩm' });

it('adds two candidates and locks the picker to the first category', async () => {
  const post = openComparison([]);
  await screen.findByRole('option', { name: 'Phones' });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'phones' } });
  fireEvent.click((await screen.findAllByText('Thêm vào so sánh'))[0]);
  await screen.findByText('Bỏ chọn');
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByText('Thêm vào so sánh')[0]);
  await table(2);
  expect(post).toHaveBeenCalledWith('/api/products/compare',
    { items: [{ productId: a }, { productId: b }] }, expect.objectContaining({ auth: false }));
});

it('removes a column and hides comparison below two selections', async () => {
  openComparison([a, b, c]);
  await table(3);
  fireEvent.click(screen.getByLabelText('Bỏ Beta khỏi so sánh'));
  const remaining = await table(2);
  expect(within(remaining).queryByText('Beta')).toBeNull();
  expect(within(remaining).getByText('Gamma')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Bỏ Gamma khỏi so sánh'));
  expect(screen.getByText(/Đã chọn 1\/3 sản phẩm/)).toBeVisible();
  expect(screen.queryByRole('region', { name: /Bảng so sánh/ })).toBeNull();
});

it('deduplicates case variants of the same ID before requesting a comparison', async () => {
  const post = openComparison([a, a.toUpperCase(), b]);
  await table(2);
  expect(post.mock.calls[0][1].items).toEqual([{ productId: a }, { productId: b }]);
});

it('limits deep links to three products and disables the fourth picker action', async () => {
  const post = openComparison([a, b, c, d]);
  await table(3);
  expect(post.mock.calls[0][1].items.map(item => item.productId)).toEqual([a, b, c]);
  expect(await screen.findByText('Thêm vào so sánh')).toBeDisabled();
  expect(screen.getAllByText('Bỏ chọn')).toHaveLength(3);
});

it('explains a mixed-category rejection without showing a comparison', async () => {
  openComparison([a, b], { status: 400 });
  expect(await screen.findByRole('alert')).toHaveTextContent('khác danh mục');
  expect(screen.queryByRole('region', { name: /Bảng so sánh/ })).toBeNull();
});

it('pairs each specification with the correct product column', async () => {
  openComparison([a, b]);
  const columns = within(await table(2)).getAllByRole('article');
  expect(columns[0]).toHaveTextContent(/Alpha.*RAM8 GB/);
  expect(columns[1]).toHaveTextContent(/Beta.*RAM16 GB/);
});

it('shows a dash for a missing specification in the affected column', async () => {
  openComparison([a, b, c]);
  const columns = within(await table(3)).getAllByRole('article');
  expect(columns[2]).toHaveTextContent(/Gamma.*RAM—/);
  expect(columns[1]).toHaveTextContent('16 GB');
});
