// Local UI fixtures only: no AI service, catalogue lookup, or network requests.
// Send /demo-error to fail the first attempt; retrying that turn succeeds.
const MOCK_PRODUCTS = {
  laptop: [
    {
      id: '038db2a7-887b-584b-b2e6-6d033d31800d',
      name: 'Acer X360 Chromebook Spin 2-in-1 Convertible Laptop',
      primaryImageUrl: null,
      displayPrice: { amount: 10000000, currency: 'VND' },
      availability: { status: 'IN_STOCK', availableQuantity: 12 },
    },
    {
      id: '052c2b4c-f33e-55e7-bbe8-6d81e58fc85b',
      name: 'Acer Nitro 5 Gaming Laptop Intel Core i5-10300H',
      primaryImageUrl: null,
      displayPrice: { amount: 14500000, currency: 'VND' },
      availability: { status: 'IN_STOCK', availableQuantity: 5 },
    },
  ],
  charger: [
    {
      id: '0014679f-27bd-5eda-99d5-574a43143f5a',
      name: 'SAMSUNG 45W Wall Charger USB Type C Adapter w/ Cable',
      primaryImageUrl: null,
      displayPrice: { amount: 500000, currency: 'VND' },
      availability: { status: 'IN_STOCK', availableQuantity: 81 },
    },
  ],
};

export function getMockAssistantResponse(message, { signal, attempt = 0, sessionId = null } = {}) {
  return new Promise((resolve, reject) => {
    function abort() {
      clearTimeout(timer);
      reject(new DOMException('Mock response cancelled', 'AbortError'));
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);

      if (message.trim() === '/demo-error' && attempt === 0) {
        reject(new Error('Simulated mock response failure'));
        return;
      }

      const query = message.toLowerCase();
      let answer =
        'Bạn có thể cho mình biết ngân sách, danh mục quan tâm và nhu cầu sử dụng (học tập, lập trình, chơi game) để mình tư vấn chính xác hơn nhé.';
      let catalogVerified = false;
      let products = [];

      if (/laptop|máy tính/.test(query)) {
        answer =
          'Đây là một số mẫu laptop phù hợp với nhu cầu của bạn trong dữ liệu mẫu. Bạn có thể bấm vào từng thẻ sản phẩm để xem thông số chi tiết.';
        catalogVerified = true;
        products = MOCK_PRODUCTS.laptop;
      } else if (/sạc|charger|samsung/.test(query)) {
        answer = 'Mình tìm thấy củ sạc nhanh Samsung 45W chính hãng phù hợp với yêu cầu của bạn.';
        catalogVerified = true;
        products = MOCK_PRODUCTS.charger;
      } else if (/headphone|tai nghe/.test(query)) {
        answer =
          'Với tai nghe, bạn nên cân nhắc nhu cầu chống ồn chủ động (ANC), có dây hay không dây và ngân sách dự kiến.';
      } else if (message.trim() === '/demo-error') {
        answer = 'Thử lại thành công! Tin nhắn trước của bạn đã được giữ nguyên mà không bị lặp.';
      }

      resolve({
        requestId: `mock-${Date.now()}`,
        sessionId: sessionId || 'mock-session-1',
        answer: `[Chế độ Demo]\n${answer}`,
        catalogVerified,
        products,
      });
    }, 600);

    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}
