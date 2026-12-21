import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ProductDescription from '../../src/features/customer/product-detail/ProductDescription';

afterEach(() => vi.unstubAllGlobals());

it.each([null, undefined, '  \n '])('omits missing or blank descriptions (%s)', description => {
  const { container } = render(<ProductDescription description={description} />);
  expect(container).toBeEmptyDOMElement();
});

it('preserves paragraphs and displays short descriptions without a toggle', () => {
  render(<ProductDescription description={'First line\n\nSecond line'} />);
  expect(screen.getByRole('heading')).toHaveTextContent('Mô tả sản phẩm');
  expect(screen.getByText(/First line/).textContent).toBe('First line\n\nSecond line');
  expect(screen.queryByRole('button')).toBeNull();
});

it('expands and collapses overflowing text', () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { this.callback = callback; }
    observe(element) {
      Object.defineProperty(element, 'scrollHeight', { value: 500, configurable: true });
      this.callback();
    }
    disconnect() {}
  });
  render(<ProductDescription description="Long description" />);
  const text = screen.getByText('Long description');
  const more = screen.getByRole('button', { name: 'Xem thêm' });
  expect(more).toHaveAttribute('aria-controls', text.id);
  fireEvent.click(more);
  expect(text).toHaveAttribute('data-collapsed', 'false');
  fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
  expect(text).toHaveAttribute('data-collapsed', 'true');
});
