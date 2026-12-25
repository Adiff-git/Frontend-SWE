import { useState } from "react";
import Dialog from '../../../components/Dialog.jsx';
import VoucherCodeInput from '../../../components/VoucherCodeInput.jsx';
import { formatVoucherError } from '../cart/cartReasons.js';
import { sortVouchersByDiscount } from "./voucherDiscount.js";
import "../../../components/VoucherPickerShared.css";
import "./VoucherPicker.css";

const formatVnd = (amount) => `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;

const REASONS = {
  VOUCHER_UNAVAILABLE: "Voucher không khả dụng",
  ENTITLEMENT_UNAVAILABLE: "Voucher đã được sử dụng",
  VOUCHER_DISABLED: "Voucher đã bị vô hiệu hóa",
  VOUCHER_NOT_STARTED: "Voucher chưa đến thời gian áp dụng",
  VOUCHER_EXPIRED: "Voucher đã hết hạn",
  GLOBAL_USAGE_EXHAUSTED: "Voucher đã hết lượt sử dụng",
  CUSTOMER_USAGE_EXHAUSTED: "Bạn đã dùng hết lượt voucher này",
  NO_ELIGIBLE_ITEMS: "Không có sản phẩm phù hợp trong giỏ",
  MINIMUM_SUBTOTAL_NOT_MET: "Chưa đạt giá trị đơn hàng tối thiểu",
};

function describeDiscount(v) {
  if (v.discountType === "PERCENTAGE") {
    const cap = v.maximumDiscount ? `, tối đa ${formatVnd(v.maximumDiscount.amount)}` : "";
    return `Giảm ${v.discountValue}%${cap}`;
  }
  return `Giảm ${formatVnd(v.discountValue)}`;
}

export default function VoucherPicker({ vouchers = [], selected, clearedReason, busy, onApplyCode, onSelect, subtotal = 0 }) {
  const sorted = sortVouchersByDiscount(vouchers, subtotal);
  const selectedId = selected?.walletEntitlementId;
  const missingSelection = selected && !vouchers.some((v) => v.walletEntitlementId === selectedId);
  const [open, setOpen] = useState(false);
  return <section className="voucher-picker" aria-label="Voucher">
    <div className="voucher-picker__row">
      <span>Voucher</span>
      {selected && <strong className="voucher-picker__code">{selected.code}</strong>}
      <button type="button" className="voucher-picker__trigger" onClick={() => setOpen(true)} disabled={busy}>
        {selected ? "Đổi voucher" : "Thêm voucher"}
      </button>
    </div>
    {clearedReason && <p className="voucher-picker__cleared" role="status">
      Voucher đã được bỏ chọn: {REASONS[clearedReason] ?? "không còn áp dụng được"}.
    </p>}

    <Dialog open={open} title="Chọn voucher" onClose={() => setOpen(false)}>
    <VoucherCodeInput busy={busy} onApply={onApplyCode} formatError={formatVoucherError} />

    {missingSelection && <p role="status">Đang áp dụng mã {selected.code}</p>}
    {vouchers.length === 0 && !selected
      ? <p className="voucher-picker__empty">Bạn chưa có voucher nào.</p>
      : <ul className="voucher-picker__list">
        <li>
          <label className="voucher-picker__option">
            <input type="radio" name="voucher" checked={selectedId == null}
              disabled={busy} onChange={() => onSelect(null)} />
            <span>Không dùng voucher</span>
          </label>
        </li>
        {sorted.map((v) => (
          <li key={v.walletEntitlementId}>
            <label className={`voucher-picker__option${v.applicable ? "" : " voucher-picker__option--disabled"}`}>
              <input type="radio" name="voucher"
                checked={selectedId === v.walletEntitlementId}
                disabled={busy || !v.applicable}
                onChange={() => onSelect(v.walletEntitlementId)} />
              <span className="voucher-picker__body">
                <strong className="voucher-picker__code">{v.code}</strong>
                <span>{v.title} · {describeDiscount(v)}</span>
                {v.minimumSubtotal.amount > 0 &&
                  <span className="voucher-picker__meta">Đơn tối thiểu {formatVnd(v.minimumSubtotal.amount)}</span>}
                {v.validUntil &&
                  <span className="voucher-picker__meta">HSD: {new Date(v.validUntil).toLocaleDateString("vi-VN")}</span>}
                {!v.applicable &&
                  <span className="voucher-picker__reason">{REASONS[v.ineligibilityReason] ?? "Không áp dụng được"}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>}
    <button type="button" className="voucher-picker__done" onClick={() => setOpen(false)}>Xong</button>
    </Dialog>
  </section>;
}