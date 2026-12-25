import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { getAddresses, createAddress } from "../../../api/addresses.js";
import { getStore, getPoints, getCart, listPaymentMethods, listVouchers, applyVoucher, removeVoucher, placeOrder } from "./checkoutApi.js";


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

function fetchCheckoutData() {
  return Promise.all([
    getCart(),
    getAddresses(),
    listVouchers().catch(() => ({ items: [] })),
    listPaymentMethods(),
    getStore(),
    getPoints().catch(() => null),
  ]);
}

export default function useCheckout() {
  // Hints from the shopping assistant (payment method, address, points, note); all optional.
  const prefill = useLocation().state ?? {};
  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [shippingFee, setShippingFee] = useState(0);
  const [balance, setBalance] = useState(null);
  const [points, setPoints] = useState("");
  const attempt = useRef({ key: null, signature: null });
  const [vouchers, setVouchers] = useState([]);
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [paymentMethodId, setPaymentMethodId] = useState(null);
  const [note, setNote] = useState("");

  const applyData = useCallback(([c, a, v, p, store, wallet]) => {
    setShippingFee(store.shippingFee);
    setBalance(wallet?.balanceVnd ?? null);
    setCart(c);
    setAddresses(a);
    setVouchers(v.items);
    setPaymentMethods(p);
    setPaymentMethodId(
      (p.find((method) => method.code === prefill.paymentMethodCode)
        ?? p.find((method) => method.code === "COD") ?? p[0])?.id ?? null,
    );
    setAddressId((cur) => cur ?? (a.find((x) => x.id === prefill.addressId)
      ?? a.find((x) => x.isDefault) ?? a[0])?.id ?? null);
    if (prefill.pointsToUse > 0) setPoints(String(prefill.pointsToUse));
    if (typeof prefill.note === "string") setNote(prefill.note);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- prefill only seeds the first load
  }, []);

  // First load: loading is already true and error already null
  useEffect(() => {
    let cancelled = false;
    fetchCheckoutData()
      .then((data) => { if (!cancelled) applyData(data); })
      .catch((err) => { if (!cancelled) setError(toCheckoutError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [applyData]);

  // Manual reload: not inside an effect, so setting state first is fine
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      applyData(await fetchCheckoutData());
    } catch (err) {
      setError(toCheckoutError(err));
    } finally {
      setLoading(false);
    }
  }, [applyData]);

  const items = (cart?.items ?? []).filter((i) => i.selected && i.purchasable);

  const updateVoucher = useCallback(async (selection) => {
      setVoucherBusy(true);
      setError(null);
      try {
        if (selection == null) {
          await removeVoucher();       // 204, no body
          setCart(await getCart());
        } else {
          setCart(await applyVoucher(selection));
          if (selection.code) {
            const wallet = await listVouchers().catch(() => null);
            if (wallet) setVouchers(wallet.items);
          }
        }
      } catch (err) {
        if (selection?.code) throw err;
        setError(toCheckoutError(err));
      } finally {
        setVoucherBusy(false);
      }
  }, []);

  const gross = Number(cart?.finalTotal?.amount ?? 0) + shippingFee;
  const maxPoints = Math.min(balance ?? 0, gross);
  const pointsToUse = Number(points);
  const validPoints = Number.isSafeInteger(pointsToUse) && pointsToUse >= 0 && pointsToUse <= maxPoints;
  const total = gross - (validPoints ? pointsToUse : 0);
  const online = paymentMethods.find((method) => method.id === paymentMethodId)?.code === "VNPAY";
  const invalidAmount = online && (total < 5000 || total > 50_000_000);
  const canSubmit = !loading && !submitting && !voucherBusy && items.length > 0 &&
    addressId != null && paymentMethodId != null && validPoints && !invalidAmount;

  const submit = useCallback(async () => {
      if (!canSubmit) return;
      const cleanNote = note.trim() || undefined;
      const signature = `${addressId}|${paymentMethodId}|${pointsToUse}|${cleanNote ?? ""}`;
      if (attempt.current.signature !== signature) {
        attempt.current = { key: crypto.randomUUID(), signature };
      }
      setSubmitting(true);
      setError(null);
      try {
        const result = await placeOrder({
          addressId, paymentMethodId, note: cleanNote, pointsToUse, idempotencyKey: attempt.current.key,
        });
        return result;
      } catch (err) {
        setError(toCheckoutError(err));
      } finally {
        setSubmitting(false);
      }
  }, [addressId, paymentMethodId, note, pointsToUse, canSubmit]);

  const addAddress = useCallback(async (payload) => {
      const created = await createAddress(payload); // throws ApiError on failure; the dialog displays it
      try {
        setAddresses(await getAddresses());          // picks up default-flag changes
      } catch {
        setAddresses((prev) => [...prev, created]);  // refetch failed, but the create succeeded
      }
      setAddressId(created.id);                      // select the new address
      return created;
  }, []);

  return {
    items, cart, addresses, addressId, setAddressId,
    note, setNote,
    subtotal: cart?.selectedSubtotal?.amount ?? 0,
    voucherDiscount: cart?.voucherDiscount?.amount ?? 0,
    shippingFee, total, online, invalidAmount, validPoints, points, setPoints, maxPoints, balance,
    paymentMethods, paymentMethodId, setPaymentMethodId,
    voucher: cart?.voucher ?? null,
    loading, submitting, error, vouchers, voucherBusy, applyCode: updateVoucher,
    selectVoucher: (id) => updateVoucher(id == null ? null : { walletEntitlementId: id }),
    canSubmit,
    submit, reload,
    addAddress,
  };
}
