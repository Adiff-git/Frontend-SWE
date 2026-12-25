import { beforeEach, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../mocks/renderWithProviders';
import { guestAuthValue } from '../mocks/authFixtures';
import { api } from '../../src/api/client';
import OrderConfirmation from '../../src/features/customer/orders/OrderConfirmation';
import MyReviewsScreen from '../../src/features/customer/reviews/MyReviewsScreen';
import ProductReviews from '../../src/features/customer/product-detail/ProductReviews';
import { orderReviewCounts, submitReview } from '../../src/features/customer/reviews/reviewsApi';
import * as media from '../../src/api/media';

vi.mock('../../src/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  assertSession: vi.fn(),
}));
vi.mock('../../src/api/media', () => ({
  createImageUpload: vi.fn(), uploadImageBytes: vi.fn(), completeImageUpload: vi.fn(),
}));

const price = { amount: 100 };
const item = { id: 8, productId: 'phone', productNameSnapshot: 'Phone', lineTotal: price,
  variantOptionsSnapshot: { color: 'red' }, quantity: 1 };
const order = { id: 3, items: [item], status: 'COMPLETED', payableTotal: price, merchandiseTotal: price,
  voucherDiscount: { amount: 0 }, placedAt: '2026-01-01' };
const review = { id: 42, productId: 'phone', orderId: 3, purchasedOptions: { color: 'red' },
  purchasedProductName: 'Phone', rating: 4, comment: 'Great', images: [{ id: 'a', finalUrl: '/a.jpg' }],
  createdAt: '2026-01-02' };
const button = name => screen.findByRole('button', { name });

beforeEach(() => {
  vi.resetAllMocks();
  api.get.mockResolvedValue({ totalPages: 1, items: [review] });
});

it('checks later pages before offering a review', async () => {
  api.get.mockResolvedValueOnce({ totalPages: 2, items: [{ ...review, id: 43, orderId: 2 }] });
  renderWithProviders(<OrderConfirmation order={order} detail skippedItems={[]} />);
  expect(await screen.findByText(/Đã đánh giá/)).toBeVisible();
  expect(api.get).toHaveBeenLastCalledWith('/api/me/reviews', { page: 1, size: 100 }, expect.anything());
  expect(screen.queryByRole('button', { name: 'Đánh giá sản phẩm' })).toBeNull();
});

it('creates a review for the exact unreviewed order item and reloads history', async () => {
  const user = userEvent.setup();
  api.get.mockResolvedValueOnce({ totalPages: 1, items: [{ ...review, purchasedOptions: { color: 'blue' } }] });
  renderWithProviders(<OrderConfirmation order={order} detail skippedItems={[]} />);
  await user.click(await button('Đánh giá sản phẩm'));
  expect(await button('Gửi đánh giá')).toBeDisabled();
  await user.click(await button('4 sao'));
  await user.type(screen.getByRole('textbox'), 'Great');
  await user.click(await button('Gửi đánh giá'));
  expect(await screen.findByText(/Đã đánh giá/)).toBeVisible();
  expect(api.post).toHaveBeenCalledWith('/api/me/orders/3/items/8/reviews', { rating: 4, comment: 'Great', imageIds: [] });
});

it('preserves the draft on server rejection for completed orders', async () => {
  const user = userEvent.setup();
  api.get.mockResolvedValue({ totalPages: 0, items: [] });
  api.post.mockRejectedValueOnce({ status: 409 });
  renderWithProviders(<OrderConfirmation order={order} detail skippedItems={[]} />);
  await user.click(await button('Đánh giá sản phẩm'));
  await user.click(await button('5 sao'));
  await user.type(screen.getByRole('textbox'), 'Draft');
  await user.click(await button('Gửi đánh giá'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Đánh giá hoặc đơn hàng đã thay đổi. Vui lòng đóng và kiểm tra lại.');
  expect(screen.getByRole('textbox')).toHaveValue('Draft');
  expect(screen.queryByText('Đã gửi đánh giá.')).toBeNull();
});

it.each(['PENDING', 'SHIPPING'])('does not load history or offer creation on %s orders', (status) => {
  renderWithProviders(<OrderConfirmation order={{ ...order, status }} detail skippedItems={[]} />);
  expect(api.get).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Đánh giá sản phẩm' })).toBeNull();
});

it('edits without replacing existing photos and confirms deletion', async () => {
  const user = userEvent.setup();
  renderWithProviders(<MyReviewsScreen />);
  await user.click(await button('Chỉnh sửa'));
  expect(screen.getByRole('textbox')).toHaveValue('Great');
  await user.click(await button('5 sao'));
  await user.click(await button('Lưu thay đổi'));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/me/reviews/42', { rating: 5, comment: 'Great' }));
  await user.click(await button('Xóa'));
  expect(api.delete).not.toHaveBeenCalled();
  api.get.mockResolvedValue({ totalPages: 0, items: [] });
  await user.click(await button('Xác nhận xóa'));
  expect(await screen.findByText(/Bạn chưa có đánh giá/)).toBeVisible();
  expect(api.delete).toHaveBeenCalledWith('/api/me/reviews/42');
});

it('only offers public review actions on owned IDs', async () => {
  renderWithProviders(<ProductReviews reviews={[review, { ...review, id: 99 }]} onChanged={vi.fn()} />);
  expect(await button('Chỉnh sửa')).toBeVisible();
  expect(screen.getAllByText('Đánh giá của bạn')).toHaveLength(1);
});

it('does not query private history for guest product views', () => {
  renderWithProviders(<ProductReviews reviews={[review]} />, { authValue: guestAuthValue });
  expect(api.get).not.toHaveBeenCalled();
  expect(screen.queryByText('Chỉnh sửa')).toBeNull();
});

it('keeps creation unavailable when a history page fails and allows retry', async () => {
  api.get.mockResolvedValueOnce({ totalPages: 2, items: [] }).mockRejectedValueOnce(new Error('offline'));
  renderWithProviders(<OrderConfirmation order={order} detail skippedItems={[]} />);
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Đánh giá sản phẩm' })).toBeNull();
  await userEvent.setup().click(await button('Thử lại'));
  expect(await screen.findByText(/Đã đánh giá/)).toBeVisible();
});

it('groups identical order lines without assigning an arbitrary review ID', () => {
  const counts = orderReviewCounts({ ...order, items: [item, { ...item, id: 9 }] }, [review]);
  expect(counts.get(8)).toEqual({ total: 2, reviewed: 1 });
  expect(counts.get(9)).toEqual(counts.get(8));
});

it('uploads new photos and preserves retained image IDs in order', async () => {
  const file = new File(['data'], 'photo.png', { type: 'image/png' });
  media.createImageUpload.mockResolvedValue({ id: 'b', uploadUrl: 'https://example.com/upload' });
  await submitReview({ review, rating: 3, comment: '', images: [...review.images, { file }] });
  expect(media.uploadImageBytes).toHaveBeenCalledWith('https://example.com/upload', file);
  expect(media.completeImageUpload).toHaveBeenCalledWith('b');
  expect(api.patch).toHaveBeenCalledWith('/api/me/reviews/42', { rating: 3, comment: null, imageIds: ['a', 'b'] });
});
