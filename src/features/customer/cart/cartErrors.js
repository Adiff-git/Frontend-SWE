export function getCartErrorMessage(error) {
  if (error?.status === 409 && error.message === 'Requested quantity is unavailable') {
    return 'Không đủ hàng: số lượng yêu cầu vượt quá tồn kho hiện có.';
  }
  return null;
}