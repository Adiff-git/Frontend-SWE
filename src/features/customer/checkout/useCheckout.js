import { useCallback, useEffect, useRef, useState } from "react";
import { getCart, listAddresses, listVouchers, applyVoucher, removeVoucher, placeOrder } from "./checkoutApi.js";

const MESSAGES = {
  CHECKOUT_IN_PROGRESS: "Đơn hàng đang được xử lý, vui lòng thử lại sau giây lát.",
  CHECKOUT_KEY_CONFLICT: "Địa chỉ đã thay đổi, vui lòng thử đặt lại.",
  CHECKOUT_CONFLICT: "Có xung đột khi đặt hàng, vui lòng thử lại.",
  VOUCHER_NOT_APPLICABLE: "Voucher đã chọn không còn áp dụng được.",
  NO_ELIGIBLE_CHECKOUT_ITEMS: "Không có sản phẩm nào đủ điều kiện để đặt hàng.",
  CHECKOUT_AMOUNT_LIMIT: "Giá trị đơn hàng vượt giới hạn cho phép.",
};

function toCheckoutError(err) {
  const body = err?.body ?? {};
  return {
    status: err?.status,
    code: body.code,
    reason: body.reason,
    skippedItems: body.skippedItems ?? [],
    message: MESSAGES[body.code] ?? body.detail ?? "Không thể đặt hàng, vui lòng thử lại.",
  };
}

export default function useCheckout() {
  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const attempt = useRef({ key: null, addressId: null });
  const [vouchers, setVouchers] = useState([]);
  const [voucherBusy, setVoucherBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, a, v] = await Promise.all([
          getCart(),
          listAddresses(),
          listVouchers().catch(() => ({ items: [] })),
      ]);
      setCart(c);
      setAddresses(a);
      setVouchers(v.items);
      setAddressId((cur) => cur ?? (a.find((x) => x.isDefault) ?? a[0])?.id ?? null);
    } catch (err) {
      setError(toCheckoutError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const items = (cart?.items ?? []).filter((i) => i.selected && i.purchasable);

  const selectVoucher = useCallback(async (walletEntitlementId) => {
      setVoucherBusy(true);
      setError(null);
      try {
        if (walletEntitlementId == null) {
          await removeVoucher();       // 204, no body
          setCart(await getCart());
        } else {
          setCart(await applyVoucher(walletEntitlementId)); // returns the updated cart
        }
      } catch (err) {
        setError(toCheckoutError(err));
      } finally {
        setVoucherBusy(false);
      }
  }, []);

  const submit = useCallback(async () => {
    if (!addressId || submitting) return;
    // Same key for retries of the same address; new key if the address changed.
    if (attempt.current.addressId !== addressId) {
      attempt.current = { key: crypto.randomUUID(), addressId };
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await placeOrder({ addressId, idempotencyKey: attempt.current.key });
      setReceipt(result); // { order, skippedItems }
      return result;
    } catch (err) {
      setError(toCheckoutError(err));
    } finally {
      setSubmitting(false);
    }
  }, [addressId, submitting]);

  return {
    items, cart, addresses, addressId, setAddressId,
    subtotal: cart?.selectedSubtotal?.amount ?? 0,
    voucherDiscount: cart?.voucherDiscount?.amount ?? 0,
    total: cart?.finalTotal?.amount ?? 0,
    voucher: cart?.voucher ?? null,
    loading, submitting, error, receipt, vouchers, voucherBusy, selectVoucher,
    canSubmit: !loading && !submitting && !voucherBusy && items.length > 0 && addressId != null,
    submit, reload: load,
  };
}