import { api, assertSession } from '../../../api/client.js';
import { createImageUpload, uploadImageBytes, completeImageUpload } from '../../../api/media.js';

const path = '/api/me/reviews';

export async function listMyReviews(generation, signal) {
  const reviews = new Map();
  let page = 0;
  while (true) {
    assertSession(generation);
    const result = await api.get(path, { page, size: 100 }, { signal });
    for (const review of result.items) reviews.set(review.id, review);
    if (++page >= result.totalPages) return [...reviews.values()];
  }
}

export async function submitReview({ action, review, orderId, item, rating, comment, images, generation }) {
  assertSession(generation);
  if (action === 'delete') return api.delete(path + '/' + review.id);

  const body = { rating, comment: comment.trim() || null };
  if (!review || images !== review.images) {
    body.imageIds = [];
    for (const image of images) {
      if (image.file) {
        assertSession(generation);
        const upload = await createImageUpload(image.file.type);
        assertSession(generation);
        await uploadImageBytes(upload.uploadUrl, image.file);
        assertSession(generation);
        await completeImageUpload(upload.id);
        body.imageIds.push(upload.id);
      } else {
        body.imageIds.push(image.id);
      }
    }
  }
  assertSession(generation);
  if (review) return api.patch(path + '/' + review.id, body);
  return api.post('/api/me/orders/' + orderId + '/items/' + item.id + '/reviews', body);
}

// Owned reviews omit orderItemId. Group indistinguishable lines instead of assigning a review to a guessed item.
export function orderReviewCounts(order, reviews) {
  const key = (productId, options) => JSON.stringify([productId, Object.entries(options ?? {}).sort()]);
  const groups = new Map();
  const counts = new Map();
  for (const item of order.items) {
    const id = key(item.productId, item.variantOptionsSnapshot);
    const group = groups.get(id) ?? { total: 0, reviewed: 0 };
    group.total++;
    groups.set(id, group);
    counts.set(item.id, group);
  }
  for (const review of reviews) {
    if (String(review.orderId) !== String(order.id)) continue;
    const group = groups.get(key(review.productId, review.purchasedOptions));
    if (group) group.reviewed++;
  }
  return counts;
}
