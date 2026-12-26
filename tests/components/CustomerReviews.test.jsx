import { useState } from 'react';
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
  expect(screen.queryByText(/Đã gửi đánh giá/)).toBeNull();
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

it('opens and navigates the review image lightbox in ProductReviews', async () => {
  const user = userEvent.setup();
  const publicReview = {
    id: 101,
    initials: 'NA',
    name: 'Nguyễn An',
    time: '2 giờ trước',
    title: 'Đẹp',
    text: 'Đẹp và chắc chắn',
    rating: 5,
    photos: ['/img-1.jpg', '/img-2.jpg'],
  };
  renderWithProviders(<ProductReviews reviews={[publicReview]} />, { authValue: guestAuthValue });

  await user.click(screen.getByRole('button', { name: 'Xem ảnh sản phẩm từ khách hàng 1' }));
  const dialog = screen.getByRole('dialog', { name: 'Xem ảnh phóng to' });
  expect(dialog).toBeVisible();
  expect(dialog.querySelector('img')).toHaveAttribute('src', '/img-1.jpg');
  expect(screen.getByText('1 / 2')).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Ảnh tiếp theo' }));
  expect(dialog.querySelector('img')).toHaveAttribute('src', '/img-2.jpg');
  expect(screen.getByText('2 / 2')).toBeVisible();

  await user.keyboard('{ArrowLeft}');
  expect(dialog.querySelector('img')).toHaveAttribute('src', '/img-1.jpg');

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Xem ảnh phóng to' })).toBeNull();
});

it('opens the review image lightbox in MyReviewsScreen', async () => {
  const user = userEvent.setup();
  renderWithProviders(<MyReviewsScreen />);
  await user.click(await screen.findByRole('button', { name: 'Xem ảnh đánh giá 1' }));
  const dialog = screen.getByRole('dialog', { name: 'Xem ảnh phóng to' });
  expect(dialog).toBeVisible();
  expect(dialog.querySelector('img')).toHaveAttribute('src', '/a.jpg');
  await user.click(screen.getByRole('button', { name: 'Đóng ảnh' }));
  expect(screen.queryByRole('dialog', { name: 'Xem ảnh phóng to' })).toBeNull();
});

it('filters and sorts product reviews via backend query parameters', async () => {
  const user = userEvent.setup();
  const initialReview = {
    id: 101,
    initials: 'NA',
    name: 'Nguyễn An',
    time: '2 giờ trước',
    title: 'Rất tốt',
    text: 'Rất tốt',
    rating: 5,
    photos: ['/img-1.jpg'],
  };
  api.get.mockResolvedValue({
    items: [
      {
        id: 202,
        rating: 4,
        comment: 'Ổn trong tầm giá',
        images: [{ id: 'img-2', finalUrl: '/filtered.jpg' }],
        author: { displayName: 'Trần Bình' },
        createdAt: new Date().toISOString(),
      },
    ],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  });

  renderWithProviders(
    <ProductReviews
      productId="prod-1"
      reviews={[initialReview]}
      summary={{ score: '4.8', count: '2' }}
    />,
    { authValue: guestAuthValue },
  );

  // Initial default render must not call backend
  expect(api.get).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: '4 sao' }));
  expect(await screen.findByText('Trần Bình')).toBeVisible();
  expect(api.get).toHaveBeenLastCalledWith(
    '/api/products/prod-1/reviews',
    { page: 0, size: 20, sort: 'createdAt,desc', rating: '4' },
    expect.objectContaining({ auth: false }),
  );

  await user.click(screen.getByRole('button', { name: 'Có hình ảnh' }));
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/products/prod-1/reviews',
      { page: 0, size: 20, sort: 'createdAt,desc', rating: '4', hasImages: 'true' },
      expect.objectContaining({ auth: false }),
    ),
  );

  await user.selectOptions(screen.getByLabelText('Sắp xếp đánh giá'), 'rating,asc');
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/products/prod-1/reviews',
      { page: 0, size: 20, sort: 'rating,asc', rating: '4', hasImages: 'true' },
      expect.objectContaining({ auth: false }),
    ),
  );

  await user.click(screen.getByRole('button', { name: 'Có nhận xét' }));
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/products/prod-1/reviews',
      { page: 0, size: 20, sort: 'rating,asc', rating: '4', hasImages: 'true', hasComment: 'true' },
      expect.objectContaining({ auth: false }),
    ),
  );
});

it('retains focus on navigation buttons, traps Tab, and restores scroll in ImageLightbox', async () => {
  const user = userEvent.setup();
  const publicReview = {
    id: 101,
    initials: 'NA',
    name: 'Nguyễn An',
    time: '2 giờ trước',
    title: 'Đẹp',
    text: 'Đẹp',
    rating: 5,
    photos: ['/img-1.jpg', '/img-2.jpg', '/img-3.jpg'],
  };
  renderWithProviders(<ProductReviews reviews={[publicReview]} />, { authValue: guestAuthValue });

  const trigger = screen.getByRole('button', { name: 'Xem ảnh sản phẩm từ khách hàng 1' });
  await user.click(trigger);

  expect(document.body.style.overflow).toBe('hidden');
  const closeBtn = screen.getByRole('button', { name: 'Đóng ảnh' });
  const nextBtn = screen.getByRole('button', { name: 'Ảnh tiếp theo' });
  expect(closeBtn).toHaveFocus();

  // Clicking Next must keep focus on Next (not yank back to Close)
  await user.click(nextBtn);
  expect(screen.getByText('2 / 3')).toBeVisible();
  expect(nextBtn).toHaveFocus();

  // Tab from last focusable button wraps back to Close button
  await user.tab();
  expect(closeBtn).toHaveFocus();

  // Backdrop click closes and restores scroll + focus
  await user.click(screen.getByRole('dialog', { name: 'Xem ảnh phóng to' }));
  expect(screen.queryByRole('dialog', { name: 'Xem ảnh phóng to' })).toBeNull();
  expect(document.body.style.overflow).toBe('');
});

it('filters out null/empty image URLs in MyReviewsScreen without shifting lightbox indices', async () => {
  const user = userEvent.setup();
  api.get.mockResolvedValue({
    totalPages: 1,
    items: [
      {
        ...review,
        images: [
          { id: 'bad-1', finalUrl: null },
          { id: 'bad-2', finalUrl: '   ' },
          { id: 'ok-1', finalUrl: '/valid-1.jpg' },
          { id: 'ok-2', finalUrl: '/valid-2.jpg' },
        ],
      },
    ],
  });
  renderWithProviders(<MyReviewsScreen />);

  const secondBtn = await screen.findByRole('button', { name: 'Xem ảnh đánh giá 2' });
  expect(screen.queryByRole('button', { name: 'Xem ảnh đánh giá 3' })).toBeNull();

  await user.click(secondBtn);
  const dialog = screen.getByRole('dialog', { name: 'Xem ảnh phóng to' });
  expect(dialog.querySelector('img')).toHaveAttribute('src', '/valid-2.jpg');
  expect(screen.getByText('2 / 2')).toBeVisible();
});

it('supports default-view pagination, error retry, and resetting on productId change', async () => {
  const user = userEvent.setup();
  const initialReview = {
    id: 101,
    initials: 'NA',
    name: 'Nguyễn An',
    time: '2 giờ trước',
    title: 'Rất tốt',
    text: 'Rất tốt',
    rating: 5,
    photos: ['/img-1.jpg'],
  };
  api.get
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({
      items: [
        {
          id: 303,
          rating: 5,
          comment: 'Trang 2',
          images: [],
          author: { displayName: 'Lê Cường' },
          createdAt: new Date().toISOString(),
        },
      ],
      page: 1,
      size: 20,
      totalElements: 25,
      totalPages: 2,
    });

  function Harness() {
    const [pid, setPid] = useState('prod-1');
    return (
      <>
        <button type="button" onClick={() => setPid('prod-2')}>Đổi sản phẩm</button>
        <ProductReviews
          productId={pid}
          reviews={[initialReview]}
          summary={{ score: '4.9', count: pid === 'prod-1' ? '25' : '1' }}
          totalReviews={pid === 'prod-1' ? 25 : 1}
        />
      </>
    );
  }

  renderWithProviders(<Harness />, { authValue: guestAuthValue });

  // Default view shows pagination when totalReviews > 20
  expect(screen.getByText('1 / 2')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Trang sau' }));

  // First attempt fails -> retry button works
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải đánh giá theo bộ lọc.');
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByText('Lê Cường')).toBeVisible();
  expect(api.get).toHaveBeenLastCalledWith(
    '/api/products/prod-1/reviews',
    { page: 1, size: 20, sort: 'createdAt,desc' },
    expect.objectContaining({ auth: false }),
  );

  // Open lightbox then switch productId -> lightbox closes and page resets
  await user.click(screen.getByRole('button', { name: 'Trang trước' }));
  await user.click(screen.getByRole('button', { name: 'Xem ảnh sản phẩm từ khách hàng 1' }));
  expect(screen.getByRole('dialog', { name: 'Xem ảnh phóng to' })).toBeVisible();

  await user.click(screen.getByRole('button', { name: 'Đổi sản phẩm' }));
  expect(screen.queryByRole('dialog', { name: 'Xem ảnh phóng to' })).toBeNull();
});
