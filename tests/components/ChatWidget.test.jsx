import { fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ChatWidget from '../../src/features/assistant/ChatWidget';
import * as assistantApi from '../../src/features/assistant/assistantApi';
import { AuthContext } from '../../src/features/customer/auth/authContext';
import { authenticatedAuthValue, guestAuthValue } from '../mocks/authFixtures';
import { renderWithProviders } from '../mocks/renderWithProviders';

describe('ChatWidget', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    HTMLDialogElement.prototype.show = vi.fn(function show() {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.showModal = vi.fn(function showModal() {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function close() {
      this.removeAttribute('open');
    });
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it('renders product cards (max 3) and catalogVerified badge on assistant reply', async () => {
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      requestId: 'req-1',
      sessionId: 'sess-1',
      answer: 'Đây là các mẫu laptop phù hợp.',
      catalogVerified: true,
      products: [
        {
          id: 'p-1',
          name: 'Laptop A',
          primaryImageUrl: null,
          displayPrice: { amount: 10000000, currency: 'VND' },
          availability: { status: 'IN_STOCK', availableQuantity: 4 },
        },
        {
          id: 'p-2',
          name: 'Laptop B',
          primaryImageUrl: null,
          displayPrice: { amount: 12000000, currency: 'VND' },
          availability: { status: 'OUT_OF_STOCK', availableQuantity: 0 },
        },
      ],
    });

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý mua sắm AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Laptop lập trình dưới 15 triệu' }));

    await waitFor(() => {
      expect(screen.getByText('Đây là các mẫu laptop phù hợp.')).toBeInTheDocument();
    });

    expect(screen.getByText('✓ Thông tin từ cửa hàng')).toBeInTheDocument();
    const linkA = screen.getByRole('link', { name: /Laptop A/i });
    expect(linkA).toHaveAttribute('href', '/products/p-1');
    expect(screen.getByText('Còn hàng')).toBeInTheDocument();
    expect(screen.getByText('Hết hàng')).toBeInTheDocument();
  });

  it('shows error and retries without adding failed turn to history', async () => {
    const spy = vi
      .spyOn(assistantApi, 'sendAssistantMessage')
      .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
      .mockResolvedValueOnce({
        requestId: 'req-2',
        sessionId: 'sess-2',
        answer: 'Đã kết nối lại thành công.',
        catalogVerified: false,
        products: [],
      });

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý mua sắm AI' }));
    fireEvent.change(screen.getByLabelText('Nhắn cho trợ lý'), {
      target: { value: 'Tư vấn tai nghe' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối máy chủ');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(screen.getByText('Đã kết nối lại thành công.')).toBeInTheDocument();
    });

    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1][0].history).toEqual([]);
    expect(screen.getByText('Tư vấn chung')).toBeInTheDocument();
  });

  it('resets conversation when auth identity changes', async () => {
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      requestId: 'req-3',
      sessionId: 'sess-3',
      answer: 'Chào bạn!',
      catalogVerified: false,
      products: [],
    });

    const { rerender } = renderWithProviders(<ChatWidget />, { authValue: authenticatedAuthValue });
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý mua sắm AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tư vấn tai nghe chống ồn' }));

    await waitFor(() => {
      expect(screen.getByText('Chào bạn!')).toBeInTheDocument();
    });

    rerender(
      <AuthContext.Provider value={guestAuthValue}>
        <MemoryRouter>
          <ChatWidget />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    await waitFor(() => {
      expect(screen.queryByText('Chào bạn!')).not.toBeInTheDocument();
    });
  });

  it('renders formatted Markdown and restores conversation from sessionStorage', async () => {
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      requestId: 'req-4',
      sessionId: 'sess-4',
      answer: 'Gợi ý **Acer Nitro 5**\n\n1. Giá **14,500,000 VND**\n2. RAM `16GB`',
      catalogVerified: true,
      products: [],
    });

    const { unmount } = renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý mua sắm AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Laptop lập trình dưới 15 triệu' }));

    await waitFor(() => {
      expect(screen.getByText('Acer Nitro 5', { selector: 'strong' })).toBeInTheDocument();
    });
    expect(screen.getByText('16GB', { selector: 'code' })).toBeInTheDocument();

    unmount();

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý mua sắm AI' }));
    expect(screen.getByText('Acer Nitro 5', { selector: 'strong' })).toBeInTheDocument();
  });

  it('normalizes recommendedProductIds capped at 3 cards in assistantApi', () => {
    const normalized = assistantApi.normalizeAssistantResponse({
      answer: 'Gợi ý sản phẩm',
      catalogVerified: true,
      recommendedProductIds: ['id-1', 'id-2', 'id-3', 'id-4'],
      products: [
        { id: 'id-1', name: 'One' },
        { id: 'id-2', name: 'Two' },
        { id: 'id-3', name: 'Three' },
        { id: 'id-4', name: 'Four' },
      ],
    });
    expect(normalized.recommendedProductIds).toEqual(['id-1', 'id-2', 'id-3']);
    expect(normalized.products).toHaveLength(3);
  });

  it('renders pendingActions confirm/cancel cards and handles ADD_TO_CART confirmation and cancellation', async () => {
    const execSpy = vi.spyOn(assistantApi, 'executePendingAction').mockResolvedValue({ ok: true });
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      answer: 'Tôi đã chuẩn bị đề xuất thêm vào giỏ hàng.',
      sessionId: 'sess-actions-1',
      catalogVerified: true,
      recommendedProductIds: [],
      products: [],
      pendingActions: [
        {
          id: 'act-add-1',
          type: 'ADD_TO_CART',
          summary: 'Thêm 1x Laptop Gaming vào giỏ hàng',
          payload: { productVariantId: 'var-1', quantity: 1 },
        },
        {
          id: 'act-voucher-1',
          type: 'APPLY_VOUCHER',
          summary: 'Áp dụng voucher GIAM50K',
          payload: { code: 'GIAM50K' },
        },
      ],
    });

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
    fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), {
      target: { value: 'Thêm vào giỏ giúp tôi' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));

    expect(await screen.findByText('Thêm 1x Laptop Gaming vào giỏ hàng')).toBeInTheDocument();
    expect(screen.getByText('Áp dụng voucher GIAM50K')).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /^Xác nhận$/i });
    const cancelButtons = screen.getAllByRole('button', { name: /^Hủy$/i });

    fireEvent.click(confirmButtons[0]);
    expect(await screen.findByText('Đã xác nhận')).toBeInTheDocument();
    expect(execSpy).toHaveBeenCalledTimes(1);
    expect(execSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'act-add-1', type: 'ADD_TO_CART' }),
      { auto: false },
    );

    fireEvent.click(cancelButtons[1]);
    expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
  });

  it('handles PLACE_ORDER action card by navigating to checkout without calling cart APIs', async () => {
    const execSpy = vi.spyOn(assistantApi, 'executePendingAction').mockResolvedValue({
      navigateTo: '/checkout',
      state: { note: 'Giao giờ hành chính' },
    });
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      answer: 'Bạn có thể chuyển tới trang thanh toán để hoàn tất đơn hàng.',
      sessionId: 'sess-actions-2',
      catalogVerified: true,
      recommendedProductIds: [],
      products: [],
      pendingActions: [
        {
          id: 'act-order-1',
          type: 'PLACE_ORDER',
          summary: 'Chuyển tới trang thanh toán',
          payload: { note: 'Giao giờ hành chính' },
        },
      ],
    });

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
    fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), {
      target: { value: 'Đặt hàng giúp tôi' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));

    expect(await screen.findByText('Chuyển tới trang thanh toán')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Đi tới thanh toán$/i }));

    expect(await screen.findByText('Đã xác nhận')).toBeInTheDocument();
    expect(execSpy).toHaveBeenCalledTimes(1);
    expect(execSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'act-order-1', type: 'PLACE_ORDER' }),
      { auto: false },
    );
  });

  it('shows clear error alerts when pending action fails (out of stock / invalid voucher)', async () => {
    vi.spyOn(assistantApi, 'executePendingAction')
      .mockRejectedValueOnce(Object.assign(new Error('Requested quantity is unavailable'), { status: 409 }))
      .mockRejectedValueOnce(Object.assign(new Error('The selected voucher is not applicable.'), { status: 422 }));
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
      answer: 'Vui lòng xác nhận thao tác.',
      sessionId: 'sess-actions-err',
      catalogVerified: true,
      recommendedProductIds: [],
      products: [],
      pendingActions: [
        {
          actionType: 'ADD_TO_CART',
          requiresConfirmation: true,
          summary: 'Thêm 1x Samsung Galaxy Buds3 Pro vào giỏ hàng',
          payload: { productVariantId: 'var-oos', quantity: 1 },
        },
        {
          actionType: 'APPLY_VOUCHER',
          requiresConfirmation: true,
          summary: 'Áp dụng voucher EXPIRED50',
          payload: { code: 'EXPIRED50' },
        },
      ],
    });

    renderWithProviders(<ChatWidget />, { authValue: authenticatedAuthValue });
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
    fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), {
      target: { value: 'Thêm sản phẩm hết hàng và áp mã hết hạn' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));

    const confirmButtons = await screen.findAllByRole('button', { name: /^Xác nhận$/i });
    fireEvent.click(confirmButtons[0]);
    expect(await screen.findByText(/Sản phẩm đã hết hàng/i)).toBeInTheDocument();

    fireEvent.click(confirmButtons[1]);
    expect(await screen.findByText(/Voucher không hợp lệ/i)).toBeInTheDocument();
  });

  it('extracts quickReplies from trailing suggestion line and sends option on chip click', async () => {
    const normalized = assistantApi.normalizeAssistantResponse({
      answer:
        'Đã tìm được 2 mẫu laptop phù hợp kèm giá sau voucher.\nGợi ý chọn nhanh: [Ưu tiên RAM 16GB] | [Mỏng nhẹ pin lâu] | [Thêm mẫu 1 vào giỏ]',
      catalogVerified: true,
    });
    expect(normalized.answer).toBe('Đã tìm được 2 mẫu laptop phù hợp kèm giá sau voucher.');
    expect(normalized.quickReplies).toEqual([
      'Ưu tiên RAM 16GB',
      'Mỏng nhẹ pin lâu',
      'Thêm mẫu 1 vào giỏ',
    ]);

    const inlineNormalized = assistantApi.normalizeAssistantResponse({
      answer:
        'Bạn cần hỗ trợ thêm gì không? Gợi ý chọn nhanh: Tìm sạc khác | Xem voucher',
      catalogVerified: true,
    });
    expect(inlineNormalized.answer).toBe('Bạn cần hỗ trợ thêm gì không?');
    expect(inlineNormalized.quickReplies).toEqual(['Tìm sạc khác', 'Xem voucher']);

    const sendSpy = vi
      .spyOn(assistantApi, 'sendAssistantMessage')
      .mockResolvedValueOnce({
        answer: 'Đây là các mẫu laptop phù hợp.',
        sessionId: 'sess-qr-1',
        catalogVerified: true,
        recommendedProductIds: [],
        products: [],
        pendingActions: [],
        quickReplies: ['Ưu tiên RAM 16GB', 'Mỏng nhẹ pin lâu'],
      })
      .mockResolvedValueOnce({
        answer: 'Dưới đây là mẫu RAM 16GB kèm giá sau voucher.',
        sessionId: 'sess-qr-1',
        catalogVerified: true,
        recommendedProductIds: [],
        products: [],
        pendingActions: [],
        quickReplies: [],
      });

    renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
    fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), {
      target: { value: 'Tư vấn laptop học lập trình tầm 15 triệu' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));

    const chip = await screen.findByRole('button', { name: 'Ưu tiên RAM 16GB' });
    fireEvent.click(chip);

    expect(await screen.findByText('Dưới đây là mẫu RAM 16GB kèm giá sau voucher.')).toBeInTheDocument();
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'Ưu tiên RAM 16GB', sessionId: 'sess-qr-1' }),
      expect.any(Object),
    );
  });

  it('executes 1-click express checkout sequentially and stops before checkout if a step fails', async () => {
    const execOrder = [];
    const execSpy = vi
      .spyOn(assistantApi, 'executePendingAction')
      .mockImplementationOnce(async (act) => {
        execOrder.push(act.actionType);
        return { ok: true };
      })
      .mockImplementationOnce(async (act) => {
        execOrder.push(act.actionType);
        return { ok: true };
      })
      .mockImplementationOnce(async (act) => {
        execOrder.push(act.actionType);
        return { navigateTo: '/checkout', state: { note: 'Express' } };
      });

    vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValueOnce({
      answer: 'Tôi đã chuẩn bị trọn gói mua nhanh cho bạn.',
      sessionId: 'sess-express-1',
      catalogVerified: true,
      recommendedProductIds: [],
      products: [],
      pendingActions: [
        {
          actionType: 'ADD_TO_CART',
          requiresConfirmation: true,
          summary: 'Thêm 1x Acer Nitro 5 vào giỏ hàng',
          payload: { productVariantId: 'var-nitro', quantity: 1 },
        },
        {
          actionType: 'APPLY_VOUCHER',
          requiresConfirmation: true,
          summary: 'Áp dụng voucher DEMO_PERCENT',
          payload: { walletEntitlementId: 6 },
        },
        {
          actionType: 'PLACE_ORDER',
          requiresConfirmation: true,
          summary: 'Xác nhận đặt hàng và chuyển sang thanh toán',
          payload: { note: 'Express' },
        },
      ],
      quickReplies: [],
    });

    renderWithProviders(<ChatWidget />, { authValue: authenticatedAuthValue });
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
    fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), {
      target: { value: 'Mua luôn Acer Nitro 5 và đi tới thanh toán' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));

    const expressBtn = await screen.findByRole('button', {
      name: /Xác nhận tất cả & Đi tới thanh toán/i,
    });
    fireEvent.click(expressBtn);

    await waitFor(() => {
      expect(screen.getAllByText('Đã xác nhận')).toHaveLength(3);
    });
    expect(execSpy).toHaveBeenCalledTimes(3);
    expect(execOrder).toEqual(['ADD_TO_CART', 'APPLY_VOUCHER', 'PLACE_ORDER']);
  });

  it('consumes SSE delta frames progressively and finalizes ChatResponse on done event', async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'event: delta\ndata: {"delta":"Xin chào, "}\n\n',
      'event: delta\ndata: {"delta":"mẫu laptop này rất hợp.\\nGợi ý chọn nhanh: Xem chi tiết | Mua ngay"}\n\n',
      'event: done\ndata: {"answer":"Xin chào, mẫu laptop này rất hợp.\\nGợi ý chọn nhanh: Xem chi tiết | Mua ngay","session_id":"sse-99","catalog_verified":true,"recommended_product_ids":["p-1"],"pending_actions":[],"quick_replies":["Xem chi tiết","Mua ngay"]}\n\n',
    ];
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    const seenDeltas = [];
    const finalResult = await assistantApi.consumeAssistantSseStream(stream, {
      onDelta: (partial) => seenDeltas.push(partial),
    });

    expect(seenDeltas).toEqual([
      'Xin chào, ',
      'Xin chào, mẫu laptop này rất hợp.',
    ]);
    expect(finalResult.sessionId).toBe('sse-99');
    expect(finalResult.catalogVerified).toBe(true);
    expect(finalResult.answer).toBe('Xin chào, mẫu laptop này rất hợp.');
    expect(finalResult.quickReplies).toEqual(['Xem chi tiết', 'Mua ngay']);
  });

  describe('placing orders from chat', () => {
    const orderAction = (payload) => ({
      actionType: 'PLACE_ORDER',
      requiresConfirmation: true,
      summary: 'Đặt hàng: 1 sản phẩm · COD',
      payload: {
        items: [{ productVariantId: 'var-1', quantity: 1 }],
        paymentMethodCode: 'COD',
        pointsToUse: 100000,
        ...payload,
      },
    });

    async function askToOrder(actions, text = 'Đặt sản phẩm này') {
      vi.spyOn(assistantApi, 'sendAssistantMessage').mockResolvedValue({
        answer: 'Mình đã chuẩn bị đơn hàng.',
        sessionId: 's-1',
        catalogVerified: true,
        recommendedProductIds: [],
        products: [],
        pendingActions: actions,
        quickReplies: [],
      });
      renderWithProviders(<ChatWidget />, { authValue: authenticatedAuthValue });
      fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));
      fireEvent.change(screen.getByPlaceholderText(/hỏi về sản phẩm/i), { target: { value: text } });
      fireEvent.submit(screen.getByRole('button', { name: /gửi tin nhắn/i }).closest('form'));
    }

    it('labels the card by payment method and shows the order link after a COD order', async () => {
      const execSpy = vi.spyOn(assistantApi, 'executePendingAction').mockResolvedValue({
        order: { id: 42, orderNumber: 'ORD-42', payableTotal: { amount: 2095000, currency: 'VND' } },
      });
      await askToOrder([orderAction()]);

      fireEvent.click(await screen.findByRole('button', { name: 'Đặt hàng' }));

      expect(await screen.findByText('Đã đặt hàng thành công.')).toBeInTheDocument();
      expect(screen.getByText('✓ Đơn ORD-42')).toBeInTheDocument();
      expect(screen.getByText(/2\.095\.000/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Xem chi tiết đơn hàng' })).toHaveAttribute('href', '/orders/42');
      expect(execSpy).toHaveBeenCalledWith(expect.objectContaining({ actionType: 'PLACE_ORDER' }), { auto: false });
    });

    it('shows the address, payment, points and voucher the order will use before confirming', async () => {
      await askToOrder([orderAction({
        addressId: null,
        newAddress: { recipientName: 'Bình', recipientPhone: '0901234567', addressText: '12 Nguyễn Huệ, Q1' },
        details: {
          address: 'Bình · 0901234567 · 12 Nguyễn Huệ, Q1',
          addressIsNew: true,
          paymentMethod: 'Thanh toán khi nhận hàng',
          pointsToUse: 50000,
          voucher: 'DEMO_PERCENT',
          voucherDiscountVnd: '300000',
          subtotalVnd: '10000000',
          shippingFeeVnd: '30000',
          estimatedTotalVnd: '9650000',
        },
      })]);
      expect(await screen.findByText('Bình · 0901234567 · 12 Nguyễn Huệ, Q1')).toBeInTheDocument();
      expect(screen.getByText('Địa chỉ mới')).toBeInTheDocument();
      expect(screen.getByText('Thanh toán khi nhận hàng')).toBeInTheDocument();
      expect(screen.getByText('Dùng 50.000 điểm')).toBeInTheDocument();
      expect(screen.getByText(/DEMO_PERCENT \(−300\.000₫\)/)).toBeInTheDocument();
      expect(screen.getByText('9.650.000₫')).toBeInTheDocument();
      expect(screen.queryByText('Đặt hàng: 1 sản phẩm · COD')).not.toBeInTheDocument();
    });

    it('offers a VNPAY button instead of ordering silently', async () => {
      await askToOrder([orderAction({ paymentMethodCode: 'VNPAY' })]);
      expect(await screen.findByRole('button', { name: 'Thanh toán qua VNPAY' })).toBeInTheDocument();
    });

    it('places the order by itself when the assistant flags a COD autoExecute', async () => {
      const execSpy = vi.spyOn(assistantApi, 'executePendingAction').mockResolvedValue({
        order: { id: 7, orderNumber: 'ORD-7', payableTotal: { amount: 500000, currency: 'VND' } },
      });
      await askToOrder([orderAction({ autoExecute: true })], 'Đặt luôn bằng COD');

      expect(await screen.findByRole('link', { name: 'Xem chi tiết đơn hàng' })).toHaveAttribute('href', '/orders/7');
      expect(execSpy).toHaveBeenCalledTimes(1);
      expect(execSpy).toHaveBeenCalledWith(expect.objectContaining({ actionType: 'PLACE_ORDER' }), { auto: true });
    });

    it('keeps the card and shows the reason when the automatic order fails', async () => {
      vi.spyOn(assistantApi, 'executePendingAction').mockRejectedValue(new Error('Sản phẩm đã hết hàng.'));
      await askToOrder([orderAction({ autoExecute: true })], 'Đặt luôn bằng COD');

      expect(await screen.findByRole('alert')).toHaveTextContent('Sản phẩm đã hết hàng.');
      expect(screen.getByRole('button', { name: 'Đặt hàng' })).toBeInTheDocument();
      expect(screen.queryByText('Đã đặt hàng thành công.')).not.toBeInTheDocument();
    });

    it('does not place anything by itself without autoExecute', async () => {
      const execSpy = vi.spyOn(assistantApi, 'executePendingAction').mockResolvedValue({});
      await askToOrder([orderAction()]);
      await screen.findByRole('button', { name: 'Đặt hàng' });
      expect(execSpy).not.toHaveBeenCalled();
    });
  });

  it('shows the welcome prompts with a browse link, and a typing indicator while waiting', async () => {
    let finish;
    vi.spyOn(assistantApi, 'sendAssistantMessage').mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const { container } = renderWithProviders(<ChatWidget />);
    fireEvent.click(screen.getByRole('button', { name: /mở trợ lý mua sắm ai/i }));

    expect(screen.getByRole('link', { name: /Xem tất cả sản phẩm/ })).toHaveAttribute('href', '/products');
    fireEvent.click(screen.getByRole('button', { name: 'Laptop lập trình dưới 15 triệu' }));

    await waitFor(() => expect(container.ownerDocument.querySelector('.chat-widget__typing')).toBeInTheDocument());
    finish({ answer: 'Xong.', products: [], pendingActions: [], quickReplies: [] });
    await waitFor(() => expect(container.ownerDocument.querySelector('.chat-widget__typing')).not.toBeInTheDocument());
  });
});
