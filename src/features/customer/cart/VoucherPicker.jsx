import { useState } from 'react';
import Dialog from '../../../components/Dialog.jsx';
import VoucherCodeInput from '../../../components/VoucherCodeInput.jsx';
import { sortVouchersByDiscount } from '../checkout/voucherDiscount.js';
import { formatVoucherError } from './cartReasons.js';
import '../../../components/VoucherPickerShared.css';
import './VoucherPicker.css';

export default function VoucherPicker({
  entries = [],
  appliedVoucher,
  clearedReason,
  busy = false,
  isLoading = false,
  isError = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  subtotal = 0,
  onApplyCode,
  onApply,
  onRemove,
  onLoadMore,
}) {
  const [open, setOpen] = useState(false);
  const sorted = sortVouchersByDiscount(entries, subtotal);
  return (
    <section className="voucher-picker" aria-label="Voucher">
      <div className="voucher-picker__head">
        <span>Mã giảm giá</span>
        {appliedVoucher && (
          <button type="button" disabled={busy} onClick={onRemove}>
            Bỏ mã {appliedVoucher.code}
          </button>
        )}
        <button type="button" className="voucher-picker__trigger" disabled={busy} onClick={() => setOpen(true)}>
          {appliedVoucher ? 'Đổi voucher' : 'Thêm voucher'}
        </button>
      </div>
      {clearedReason && <p className="voucher-picker__reason">{clearedReason}</p>}

      <Dialog open={open} title="Chọn voucher" onClose={() => setOpen(false)}>
        <VoucherCodeInput busy={busy} onApply={onApplyCode} formatError={formatVoucherError} />
        {isLoading && <p>Đang tải mã giảm giá...</p>}
        {isError && <p>Không tải được danh sách mã giảm giá.</p>}
        {!isLoading && !isError && entries.length === 0 && <p>Bạn chưa có mã giảm giá khả dụng.</p>}
        <div className="voucher-picker__list">
          {sorted.map((voucher) => (
            <article key={voucher.walletEntitlementId} className="voucher-picker__item">
              <div>
                <strong>{voucher.code}</strong>
                <span>{voucher.title}</span>
                <p>{voucher.discountText}</p>
                {!voucher.applicable && voucher.ineligibilityReason && (
                  <small>{voucher.ineligibilityReason}</small>
                )}
              </div>
              <button
                type="button"
                disabled={busy || !voucher.applicable}
                onClick={() => onApply?.({ walletEntitlementId: voucher.walletEntitlementId })}
              >
                {appliedVoucher?.walletEntitlementId === voucher.walletEntitlementId ? 'Đang áp dụng' : 'Áp dụng'}
              </button>
            </article>
          ))}
        </div>
        {hasNextPage && (
          <button className="voucher-picker__more" type="button" disabled={isFetchingNextPage} onClick={onLoadMore}>
            {isFetchingNextPage ? 'Đang tải...' : 'Xem thêm mã'}
          </button>
        )}
        <button type="button" className="voucher-picker__done" onClick={() => setOpen(false)}>Xong</button>
      </Dialog>
    </section>
  );
}
