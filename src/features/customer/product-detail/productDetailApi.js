import { api } from '../../../api/client.js';
import { getProductDetail } from '../../../api/products.js';
import { filterVariantsForProduct } from '../cart/cartMappers.js';
import { highlights as mockHighlights } from '../../../mocks/product-detail.js';

// TODO: No highlights endpoint exists; this is mock fallback data only.
// (product.description is available from the API and is exposed as `description`.)
const MOCK_HIGHLIGHTS = mockHighlights;

const COLOR_KEYS = ['color', 'Color', 'colour', 'Colour'];
const STATUS_LABELS = { IN_STOCK: 'Còn hàng', OUT_OF_STOCK: 'Hết hàng', INVENTORY_UNAVAILABLE: 'Hết hàng' };

const asArray = (value) => (Array.isArray(value) ? value : []);
const asObject = (value) => (value && typeof value === 'object' ? value : {});

function firstNonEmptyUrl(...values) {
  return values.find((value) => typeof value === 'string' && value.trim()) ?? null;
}

function formatAmount(amount) {
  const value = Number(amount);
  return Number.isFinite(value) ? value : 0;
}

function formatMoney(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 'Liên hệ';
  return `${new Intl.NumberFormat('vi-VN').format(value)}₫`;
}

function formatCount(value) {
  const count = Number(value);
  return new Intl.NumberFormat('vi-VN').format(Number.isFinite(count) ? count : 0);
}

function formatScore(value) {
  const score = Number(value);
  if (value === null || value === undefined || !Number.isFinite(score) || score <= 0) {
    return 'Chưa có đánh giá';
  }
  return score.toFixed(1);
}

function inventoryQuantity(variant) {
  const quantity = Number(variant?.availability?.availableQuantity);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
}

function isVariantInStock(variant) {
  return variant?.availability?.status === 'IN_STOCK' && inventoryQuantity(variant) > 0;
}

/** Color from variant.options, or null when the product has no color option. */
function readColor(variant) {
  const options = asObject(variant?.options);
  for (const key of COLOR_KEYS) {
    if (options[key]) return String(options[key]);
  }
  return null;
}

/** Label for a variant: options.storage if present, else the non-color option values, else "Phiên bản n". */
function readVariantLabel(variant, index) {
  const options = asObject(variant?.options);
  if (options.storage) return String(options.storage);
  const rest = Object.entries(options)
    .filter(([key]) => !COLOR_KEYS.includes(key))
    .map(([, value]) => String(value));
  return rest.length ? rest.join(' / ') : `Phiên bản ${index + 1}`;
}

/**
 * Real pricing from variant.pricing (spec v1.3.0). `pricing` may be null, in which case
 * originalPrice === price and the UI should show no strikethrough.
 */
function readPrices(variant) {
  const price = formatAmount(variant?.sellingPrice?.amount);
  const pricing = variant?.pricing;
  const original = pricing?.originalPrice?.amount;
  const discount = Number(pricing?.directUnitDiscount?.amount) || 0;
  const originalPrice = discount > 0 && original != null ? formatAmount(original) : price;
  const salePercentage = discount > 0 ? Number(pricing?.salePercentage) || null : null;
  return { price, originalPrice, salePercentage };
}

// Backend has no review title field; this title is derived from the comment only.
function deriveReviewTitle(comment) {
  const text = typeof comment === 'string' ? comment.trim() : '';
  if (!text) return 'Không có tiêu đề';
  const firstLine = text.split(/\r?\n/, 1)[0].trim();
  const firstSentence = firstLine.split(/[.!?]/, 1)[0].trim();
  return firstSentence || text;
}

function toInitials(displayName) {
  const words = String(displayName ?? '').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase() || 'KH';
}

function formatReviewTime(createdAt) {
  const timestamp = Date.parse(createdAt);
  if (!Number.isFinite(timestamp)) return 'Thời gian không xác định';
  const elapsedHours = Math.floor((Date.now() - timestamp) / (60 * 60 * 1000));
  if (elapsedHours < 1) return 'Vừa xong';
  if (elapsedHours < 24) return `${elapsedHours} giờ trước`;
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 30) return `${elapsedDays} ngày trước`;
  return new Date(timestamp).toLocaleDateString('vi-VN');
}

const SPEC_LABELS = { physical_ram: 'RAM' };

function toSpecLabel(key) {
  return SPEC_LABELS[key] ?? key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
}

function stringifySpecValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'object') {
    if (value.raw != null) return String(value.raw);
    const amount = value.amount ?? value.value;
    if (amount != null) return value.unit ? `${amount} ${value.unit}` : String(amount);
    return JSON.stringify(value);
  }
  return String(value);
}

export function toProductHeroView(product) {
  const variants = asArray(product?.variants);
  const options = variants.map((variant, index) => {
    const { price, originalPrice, salePercentage } = readPrices(variant);
    return {
      variantId: String(variant?.id ?? ''),
      storage: readVariantLabel(variant, index),
      color: readColor(variant),
      price,
      originalPrice,
      salePercentage,
      sku: String(variant?.sku ?? ''),
      inventory: inventoryQuantity(variant),
      inStock: isVariantInStock(variant),
    };
  });

  if (!options.length) {
    options.push({
      variantId: '',
      storage: 'Mặc định',
      color: null,
      price: 0,
      originalPrice: 0,
      salePercentage: null,
      sku: '',
      inventory: 0,
      inStock: false,
    });
  }

  const images = asArray(product?.images)
    .slice()
    .sort((a, b) => Number(a?.displayOrder ?? 0) - Number(b?.displayOrder ?? 0));
  const image = firstNonEmptyUrl(
    product?.primaryImageUrl,
    ...images.map((item) => item?.url),
  );

  return {
    name: String(product?.name ?? ''),
    sku: String(variants[0]?.sku ?? ''),
    color: readColor(variants[0]), // null when the product has no color option
    inventory: inventoryQuantity(variants[0]),
    image,
    images: images.map((item) => ({ url: item?.url, alt: item?.altText ?? '' })).filter((item) => item.url),
    options,
    // Dimensions for building option pickers: [{ key, label, values: [{ key, label }] }]
    optionDimensions: asArray(product?.optionDimensions),
    inStock: isVariantInStock(variants[0]),
  };
}

export function toHighlightsView() {
  return MOCK_HIGHLIGHTS.map((item) => ({ ...item }));
}

/** Specs for one variant (defaults to the first). Pass a variantId to follow the selected variant. */
export function toSpecificationsView(product, variantId) {
  const variants = asArray(product?.variants);
  const variant = variants.find((item) => item?.id === variantId) ?? variants[0];
  const values = asObject(variant?.technicalSpecifications?.values);
  const items = Object.entries(values)
    .map(([key, value]) => [toSpecLabel(key), stringifySpecValue(value)])
    .filter(([, text]) => text !== '');

  return items.length ? [{ title: 'Thông số kỹ thuật', icon: 'chip', items }] : [];
}

/**
 * Real distribution from GET /rating-summary -> ratingDistribution { "1".."5" }.
 * Returns [] when the backend doesn't send it, so the UI can hide the block instead of faking bars.
 */
function toDistributionView(ratingSummary) {
  const dist = ratingSummary?.ratingDistribution;
  if (!dist || typeof dist !== 'object') return [];
  const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, n: Number(dist[stars]) || 0 }));
  const total = counts.reduce((sum, row) => sum + row.n, 0) || Number(ratingSummary?.reviewCount) || 0;
  return counts.map(({ stars, n }) => ({
    stars,
    count: formatCount(n),
    width: total ? `${((n / total) * 100).toFixed(1)}%` : '0%',
  }));
}

export function toReviewsView(reviewPage, ratingSummary, photoCount) {
  const reviews = asArray(reviewPage?.items).map((review) => ({
    id: review?.id,
    initials: toInitials(review?.author?.displayName),
    name: String(review?.author?.displayName ?? 'Khách hàng'),
    time: formatReviewTime(review?.createdAt),
    title: deriveReviewTitle(review?.comment),
    text: String(review?.comment ?? ''),
    photos: asArray(review?.images).map((image) => image?.finalUrl).filter((url) => typeof url === 'string' && url.trim()),
    rating: Math.min(5, Math.max(1, Number(review?.rating) || 1)),
    purchasedOptions: review?.purchasedOptions ?? null,
  }));

  return {
    reviews,
    summary: {
      score: formatScore(ratingSummary?.averageRating),
      count: formatCount(ratingSummary?.reviewCount ?? reviewPage?.totalElements ?? 0),
      // No "units sold" on product detail; every review is a verified purchase, so hide this stat.
      purchased: null,
      // null => unknown (request failed); UI should show "—" or hide it.
      withPhotos: photoCount == null ? null : formatCount(photoCount),
    },
    distribution: toDistributionView(ratingSummary),
  };
}

export function toSimilarProductView(item) {
  const availability = asObject(item?.availability);
  const image = firstNonEmptyUrl(item?.primaryImageUrl);
  const categoryName = item?.category?.name;
  const discount = Number(item?.pricing?.directUnitDiscount?.amount) || 0;
  const originalAmount = item?.pricing?.originalPrice?.amount;

  return {
    id: item?.id ?? '',
    name: String(item?.name ?? ''),
    image,
    price: formatMoney(item?.displayPrice?.amount),
    oldPrice: discount > 0 && originalAmount != null ? formatMoney(originalAmount) : null,
    status: STATUS_LABELS[availability.status] ?? 'Đang cập nhật',
    inStock: availability.status === 'IN_STOCK',
    colors: [], // TODO: no color data in listing items
    colorName: '',
    specs: categoryName ? [String(categoryName)] : [],
    variantId: item?.representativeVariantId ?? null,
    averageRating: item?.averageRating ?? null,
    reviewCount: Number(item?.reviewCount) || 0,
  };
}

export function toSimilarProductViews(payload) {
  const items = Array.isArray(payload) ? payload : asArray(payload?.items);
  return items.map((item) => toSimilarProductView(item));
}

export function toProductDetailViewModel({ product, reviews, summary, similar, photoCount } = {}) {
  const productHero = toProductHeroView(product);
  const reviewsView = toReviewsView(reviews, summary, photoCount);

  return {
    product: productHero,
    highlights: toHighlightsView(),
    description: product?.description ?? null,
    categoryName: product?.category?.name ?? null,
    brandName: product?.brand?.name ?? null,
    specifications: toSpecificationsView(product),
    reviews: reviewsView.reviews,
    summary: reviewsView.summary,
    distribution: reviewsView.distribution,
    similarProducts: toSimilarProductViews(similar),
    reviewCount: Number(summary?.reviewCount ?? reviews?.totalElements ?? 0) || 0,
    averageRating: summary?.averageRating ?? null,
    inStock: productHero.inStock,
  };
}

function publicRequestOptions(options) {
  return { auth: false, signal: options?.signal };
}

export function getProductVariants(id, options = {}) {
  return getProductDetail(id, options).then((product) => {
    const variants = filterVariantsForProduct(product?.variants, product?.id);
    return toProductHeroView({ ...product, variants }).options.filter((option) => option.variantId);
  });
}

export function getProductReviews(id, options = {}) {
  return api.get(
    `/api/products/${encodeURIComponent(id)}/reviews`,
    { page: 0, size: 20, sort: 'createdAt,desc' },
    publicRequestOptions(options),
  );
}

/** Number of reviews that have photos: one tiny request, read totalElements. */
export function getReviewPhotoCount(id, options = {}) {
  return api
    .get(
      `/api/products/${encodeURIComponent(id)}/reviews`,
      { page: 0, size: 1, hasImages: 'true' }, // spec requires lowercase true/false
      publicRequestOptions(options),
    )
    .then((page) => Number(page?.totalElements) || 0);
}

export function getRatingSummary(id, options = {}) {
  return api.get(`/api/products/${encodeURIComponent(id)}/rating-summary`, undefined, publicRequestOptions(options));
}

export function getSimilarProducts(id, options = {}) {
  return api.get(
    `/api/products/${encodeURIComponent(id)}/similar`,
    { limit: 10 },
    publicRequestOptions(options),
  );
}

export async function getProductDetailData(id, options = {}) {
  const requestOptions = { signal: options?.signal };
  const [productResult, reviewsResult, ratingResult, similarResult, photosResult] = await Promise.allSettled([
    getProductDetail(id, requestOptions),
    getProductReviews(id, requestOptions),
    getRatingSummary(id, requestOptions),
    getSimilarProducts(id, requestOptions),
    getReviewPhotoCount(id, requestOptions),
  ]);

  if (productResult.status === 'rejected') throw productResult.reason;

  const settledValue = (result) => (result.status === 'fulfilled' ? result.value : null);

  return {
    data: toProductDetailViewModel({
      product: settledValue(productResult),
      reviews: settledValue(reviewsResult),
      summary: settledValue(ratingResult),
      similar: settledValue(similarResult),
      photoCount: settledValue(photosResult),
    }),
    // photos failing is silent: the stat just shows "—". Keys unchanged so the hook/page need no edits.
    sectionErrors: {
      reviews: reviewsResult.status === 'rejected',
      rating: ratingResult.status === 'rejected',
      similar: similarResult.status === 'rejected',
    },
  };
}

export function createProductShareLink(productId) {
  return api.post(
    `/api/products/${encodeURIComponent(productId)}/share-link`,
    undefined, // the endpoint rejects a request body
    { auth: false }, // public, so an expired token can't cause a 401
  );
}