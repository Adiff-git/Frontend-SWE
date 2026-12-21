import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { guestAuthValue } from '../mocks/authFixtures.js';
import { makeRawCart, rawProductWithVariants } from '../mocks/cartFixtures.js';
import { renderWithProviders } from '../mocks/renderWithProviders.jsx';

vi.mock('../../src/features/customer/cart/cartApi.js', () => ({
  getCart: vi.fn(),
  addCartItem: vi.fn(),
  updateCartQuantity: vi.fn(),
  changeCartVariant: vi.fn(),
  selectCartItem: vi.fn(),
  selectAllCartItems: vi.fn(),
  removeCartItem: vi.fn(),
  applyCartVoucher: vi.fn(),
  removeCartVoucher: vi.fn(),
  getVoucherWalletPage: vi.fn(),
}));

import * as cartApi from '../../src/features/customer/cart/cartApi.js';
import { toProductHeroView } from '../../src/features/customer/product-detail/productDetailApi.js';
import ProductHero from '../../src/features/customer/product-detail/ProductHero.jsx';

function LocationProbe() {
  const location = useLocation();
  return (
    <div>
      <span data-testid="pathname">{location.pathname}</span>
      <span data-testid="intent">{location.state?.intent ?? ''}</span>
    </div>
  );
}

describe('ProductHero images and promotions', () => {
  it('uses the first ordered image without a primary image and hides broken media', () => {
    const product = toProductHeroView({
      ...rawProductWithVariants, primaryImageUrl: null,
      images: [{ url: '/back.jpg', displayOrder: 2 }, { url: '/front.jpg', displayOrder: 1 }],
    });
    renderWithProviders(<ProductHero product={product} />);
    const image = screen.getByRole('img');
    expect(image).toHaveAttribute('src', '/front.jpg');
    expect(image).toBeVisible();
    fireEvent.error(image);
    expect(image).not.toBeVisible();
  });

  it('shows the selling price, original price and discount for an active promotion', () => {
    const product = toProductHeroView({
      ...rawProductWithVariants,
      variants: [{
        ...rawProductWithVariants.variants[0], sellingPrice: { amount: '8000000' },
        pricing: { originalPrice: { amount: '10000000' }, directUnitDiscount: { amount: '2000000' } },
      }],
    });
    renderWithProviders(<ProductHero product={product} />);
    expect(screen.getByText('8.000.000₫', { selector: 'strong' })).toBeVisible();
    expect(screen.getByText('10.000.000₫', { selector: 'del' })).toBeVisible();
    expect(screen.getByText('-20%')).toBeVisible();
  });

  it('hides the original price and percentage without an active discount', () => {
    const product = toProductHeroView({
      ...rawProductWithVariants,
      variants: [{
        ...rawProductWithVariants.variants[0], sellingPrice: { amount: '8000000' },
        pricing: { originalPrice: { amount: '10000000' }, directUnitDiscount: { amount: '0' } },
      }],
    });
    renderWithProviders(<ProductHero product={product} />);
    expect(screen.getByText('8.000.000₫', { selector: 'strong' })).toBeVisible();
    expect(screen.queryByText('10.000.000₫')).toBeNull();
    expect(screen.queryByText(/-\d+%/)).toBeNull();
  });
});

describe('ProductHero add-to-cart', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cartApi.getCart).mockResolvedValue(makeRawCart());
    vi.mocked(cartApi.addCartItem).mockResolvedValue(makeRawCart());
  });

  it('shows only the selected variant specifications', async () => {
    const user = userEvent.setup();
    const product = toProductHeroView({
      ...rawProductWithVariants,
      variants: rawProductWithVariants.variants.map((variant, index) => ({
        ...variant,
        technicalSpecifications: { values: { chip: `Processor ${index}` } },
      })),
    });
    renderWithProviders(<ProductHero product={product} />);
    expect(screen.getByRole('heading', { name: 'Thông số kỹ thuật' })).toBeVisible();
    expect(screen.getByText('Processor 0')).toBeVisible();
    await user.click(screen.getByText(product.options[1].storage, { selector: 'strong' }));
    expect(screen.queryByText('Processor 0')).toBeNull();
    expect(screen.getByText('Processor 1')).toBeVisible();
  });

  it('announces quantity changes and respects the selected variant inventory', async () => {
    const user = userEvent.setup();
    const product = toProductHeroView(rawProductWithVariants);
    product.options[0].inventory = 2;
    renderWithProviders(<ProductHero product={product} />);

    const minus = screen.getByRole('button', { name: 'Giảm số lượng' });
    const plus = screen.getByRole('button', { name: 'Tăng số lượng' });
    expect(minus).toBeDisabled();
    await user.click(plus);
    expect(screen.getByText('2', { selector: 'output' })).toHaveAttribute('aria-live', 'polite');
    expect(plus).toBeDisabled();
    await user.click(minus);
    expect(minus).toBeDisabled();
  });

  it('adds the selected authoritative variant for an authenticated shopper', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductHero product={toProductHeroView(rawProductWithVariants)} />, {
      initialEntries: ['/products/product-1'],
    });

    await user.click(await screen.findByRole('button', { name: /Thêm vào giỏ hàng/i }));

    expect(cartApi.addCartItem).toHaveBeenCalledWith({
      productVariantId: '00000000-0000-4000-8000-000000000011',
      quantity: 1,
    });
  });

  it('restores return-url intent without auto-submitting', async () => {
    const user = userEvent.setup();
    const product = toProductHeroView(rawProductWithVariants);
    product.options[0].inStock = false;
    product.options[0].inventory = 0;
    renderWithProviders(<ProductHero product={product} inStock={false} />, {
      initialEntries: ['/products/product-1?add=1&variant=00000000-0000-4000-8000-000000000013&quantity=2'],
    });

    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(cartApi.addCartItem).not.toHaveBeenCalled();
    expect(screen.getByText('SKU: IP15PM-512-NAT')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Thêm vào giỏ hàng/i }));
    expect(cartApi.addCartItem).toHaveBeenCalledWith({
      productVariantId: product.options[1].variantId,
      quantity: 2,
    });
  });

  it('preserves add intent for a guest', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <ProductHero product={toProductHeroView(rawProductWithVariants)} />
        <LocationProbe />
      </>,
      { authValue: guestAuthValue, initialEntries: ['/products/product-1'] },
    );

    await user.click(await screen.findByRole('button', { name: /Thêm vào giỏ hàng/i }));

    expect(screen.getByTestId('pathname')).toHaveTextContent('/login');
    expect(screen.getByTestId('intent')).toHaveTextContent('add=1');
  });
});
