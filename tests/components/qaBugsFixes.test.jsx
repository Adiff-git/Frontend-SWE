import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import VariantPicker from '../../src/features/customer/cart/VariantPicker.jsx';
import { mapApiError } from '../../src/features/customer/cart/cartReasons.js';
import { readFilters, writeFilters } from '../../src/features/customer/category/filterParams.js';

describe('PR #25 QA bug-fix regressions', () => {
  it('reads and writes URL filters safely, ignoring malformed specs and duplicate/empty brandIds', () => {
    const params = new URLSearchParams(
      'categoryId=tech&brandId=dell&brandId=&brandId=dell&minPrice=1000&maxPrice=abc&specs='
      + encodeURIComponent(JSON.stringify({
        physical_ram: null,
        bad: 'not-an-object',
        missingOp: { value: 16 },
        storage: { op: 'gte', min: 256, unit: 'GB' },
      })),
    );
    const filters = readFilters(params);
    expect(filters.brands).toEqual(['dell']);
    expect(filters.minPrice).toBe(1000);
    expect(filters.maxPrice).toBeNull();
    expect(filters.specs).toEqual({ storage: { op: 'gte', min: 256, unit: 'GB' } });

    const written = writeFilters(new URLSearchParams('categoryId=tech&q=laptop'), filters);
    expect(written.get('categoryId')).toBe('tech');
    expect(written.get('q')).toBe('laptop');
    expect(written.getAll('brandId')).toEqual(['dell']);
    expect(written.get('minPrice')).toBe('1000');
    expect(JSON.parse(written.get('specs'))).toEqual({ storage: { op: 'gte', min: 256, unit: 'GB' } });
  });

  it('formats VariantPicker prices safely for numbers, numeric strings, priceDisplay, and nullish values', () => {
    render(
      <VariantPicker
        item={{ name: 'Laptop', variantId: 'v-current' }}
        variants={[
          { variantId: 'v1', storage: '16GB', price: 24000000 },
          { variantId: 'v2', storage: '32GB', price: '28800000' },
          { variantId: 'v3', storage: '64GB', priceDisplay: '35.000.000₫', price: 999 },
          { variantId: 'v4', storage: 'Empty', price: null },
        ]}
      />,
    );

    expect(screen.getByText('24.000.000₫')).toBeInTheDocument();
    expect(screen.getByText('28.800.000₫')).toBeInTheDocument();
    expect(screen.getByText('35.000.000₫')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Empty/ })).toBeInTheDocument();
  });

  it('maps 409 Requested quantity is unavailable to Vietnamese message in mapApiError', () => {
    expect(mapApiError({ status: 409, message: 'Requested quantity is unavailable' }))
      .toBe('Không đủ hàng: số lượng yêu cầu vượt quá tồn kho hiện có.');
    expect(mapApiError({ status: 409, data: { detail: 'Requested quantity is unavailable' } }))
      .toBe('Không đủ hàng: số lượng yêu cầu vượt quá tồn kho hiện có.');
  });
});
