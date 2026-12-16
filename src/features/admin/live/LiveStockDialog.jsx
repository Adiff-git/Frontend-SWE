import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import {
  correctAdminInventory,
  getAdminInventoryVariant,
  replenishAdminInventory,
} from '../../../api/adminInventory';
import useAuth from '../../../hooks/useAuth';
import { STOCK_STATUS_LABELS } from '../adminErrors';
import { Alert } from '../shared';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';
import {
  abandonPendingStockCommand,
  clearPendingStockCommandsForOtherGenerations,
  clearPendingStockDefiniteError,
  clearPendingStockSuccess,
  executePendingStockCommand,
  getPendingStockCommand,
  getPendingStockDefiniteError,
  getPendingStockSuccess,
  subscribePendingStockCommand,
} from './pendingStockCommands';

const POSITIVE_INT = /^[1-9][0-9]*$/;
const NONZERO_INT = /^-?[1-9][0-9]*$/;
const MAX_JAVA_LONG = 9223372036854775807n;
const MIN_JAVA_LONG = -9223372036854775808n;

function isWithinJavaLong(trimmed) {
  try {
    const val = BigInt(trimmed);
    return val >= MIN_JAVA_LONG && val <= MAX_JAVA_LONG;
  } catch {
    return false;
  }
}

export default function LiveStockDialog({ variantId, initialVariant, onClose, onSaved }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();

  const storedCommand = useSyncExternalStore(
    subscribePendingStockCommand,
    () => getPendingStockCommand(generation, variantId),
    () => getPendingStockCommand(generation, variantId),
  );
  const settledDefiniteError = useSyncExternalStore(
    subscribePendingStockCommand,
    () => getPendingStockDefiniteError(generation, variantId),
    () => getPendingStockDefiniteError(generation, variantId),
  );
  const settledSuccess = useSyncExternalStore(
    subscribePendingStockCommand,
    () => getPendingStockSuccess(generation, variantId),
    () => getPendingStockSuccess(generation, variantId),
  );

  const [mode, setMode] = useState('replenish');
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [hasLocalDraft, setHasLocalDraft] = useState(false);
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [submittedOperationId, setSubmittedOperationId] = useState(null);
  const [validationError, setValidationError] = useState('');
  const observedPendingOpIdRef = useRef(null);

  useEffect(() => {
    clearPendingStockCommandsForOtherGenerations(generation);
  }, [generation]);

  const detailQuery = useQuery({
    queryKey: ['admin', 'inventory', 'detail', variantId, generation],
    queryFn: ({ signal }) => getAdminInventoryVariant(variantId, { signal }),
    initialData: initialVariant,
    retry: false,
  });

  const variant = detailQuery.data;

  const isInFlight = storedCommand?.status === 'pending';
  const isUncertain = storedCommand?.status === 'uncertain';
  const isLocked = isInFlight || isUncertain;

  const callbacksRef = useRef({ notify, onSaved, onClose, sku: '' });

  useEffect(() => {
    callbacksRef.current = { notify, onSaved, onClose, sku: variant?.sku || '' };
  }, [notify, onSaved, onClose, variant?.sku]);

  useEffect(() => {
    if (storedCommand?.status === 'pending') {
      observedPendingOpIdRef.current = storedCommand.operationId;
    }
  }, [storedCommand]);

  useEffect(() => {
    if (settledSuccess && observedPendingOpIdRef.current === settledSuccess.operationId) {
      observedPendingOpIdRef.current = null;
      if (!clearPendingStockSuccess(generation, variantId, settledSuccess.operationId)) return;
      const { result } = settledSuccess;
      const { notify: notifyFn, onSaved: onSavedFn, onClose: onCloseFn, sku } = callbacksRef.current;
      notifyFn(
        `Đã cập nhật tồn kho SKU ${sku}: còn ${result.onHandAfter} (khả dụng ${result.availableAfter}).`,
      );
      onSavedFn?.(result);
      onCloseFn();
    }
  }, [settledSuccess, generation, variantId]);

  const mutation = useMutation({
    mutationFn: (cmd) =>
      executePendingStockCommand({
        generation,
        variantId,
        command: cmd,
        executor: async (activeCmd) => {
          const result =
            activeCmd.mode === 'replenish'
              ? await replenishAdminInventory(variantId, {
                  operationId: activeCmd.operationId,
                  delta: activeCmd.delta,
                  reason: activeCmd.reason,
                })
              : await correctAdminInventory(variantId, {
                  operationId: activeCmd.operationId,
                  delta: activeCmd.delta,
                  reason: activeCmd.reason,
                });
          queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
          return result;
        },
      }),
    onSuccess: (result, cmd) => {
      observedPendingOpIdRef.current = null;
      if (!clearPendingStockSuccess(generation, variantId, cmd.operationId)) return;
      notify(
        `Đã cập nhật tồn kho SKU ${variant?.sku || ''}: còn ${result.onHandAfter} (khả dụng ${result.availableAfter}).`,
      );
      onSaved?.(result);
      onClose();
    },
    onError: (err, cmd) => {
      setSubmittedOperationId(cmd.operationId);
      setHasLocalDraft(false);
      if ((err?.code || err?.data?.code) === 'INVENTORY_OPERATION_CONFLICT') {
        setOperationId(crypto.randomUUID());
        setSubmittedOperationId(null);
      }
    },
  });

  const displaySource = storedCommand || (!hasLocalDraft && settledDefiniteError ? settledDefiniteError : null);
  const activeMode = displaySource ? displaySource.mode : mode;
  const displayDelta = displaySource ? displaySource.delta : delta;
  const displayReason = displaySource ? displaySource.reason : reason;
  const effectiveError =
    mutation.error || storedCommand?.error || settledDefiniteError?.error || null;

  const submit = (event) => {
    event.preventDefault();
    if (isInFlight || mutation.isPending) return;
    setValidationError('');

    if (isUncertain && storedCommand) {
      mutation.mutate({
        operationId: storedCommand.operationId,
        mode: storedCommand.mode,
        delta: storedCommand.delta,
        reason: storedCommand.reason,
      });
      return;
    }

    const trimmedDelta = displayDelta.trim();
    const trimmedReason = displayReason.trim();
    if (variant?.productStatus === 'ARCHIVED') {
      setValidationError('Không thể điều chỉnh tồn kho cho sản phẩm đã lưu trữ.');
      return;
    }
    if (variant?.stockStatus === 'UNAVAILABLE') {
      setValidationError('Biến thể chưa có bản ghi tồn kho khả dụng.');
      return;
    }
    if (activeMode === 'replenish' && (!POSITIVE_INT.test(trimmedDelta) || !isWithinJavaLong(trimmedDelta))) {
      setValidationError('Số lượng nhập thêm phải là số nguyên dương hợp lệ (trong giới hạn 64-bit).');
      return;
    }
    if (activeMode === 'correct') {
      if (!NONZERO_INT.test(trimmedDelta) || !isWithinJavaLong(trimmedDelta)) {
        setValidationError('Số lượng điều chỉnh phải là số nguyên khác 0 hợp lệ (vd: 5 hoặc -2).');
        return;
      }
      if (!trimmedReason) {
        setValidationError('Điều chỉnh kiểm kê bắt buộc phải nhập lý do.');
        return;
      }
    }
    if ([...trimmedReason].length > 500) {
      setValidationError('Lý do / ghi chú tối đa 500 ký tự.');
      return;
    }

    const cmd = {
      operationId,
      mode: activeMode,
      delta: trimmedDelta,
      reason: trimmedReason,
    };
    mutation.mutate(cmd);
  };

  const handleCloseDialog = () => {
    if (isInFlight) return;
    observedPendingOpIdRef.current = null;
    clearPendingStockDefiniteError(generation, variantId);
    if (settledSuccess) {
      clearPendingStockSuccess(generation, variantId, settledSuccess.operationId);
    }
    onClose();
  };

  const handleFieldChange = (field) => (e) => {
    if (isLocked || mutation.isPending) return;
    const nextValue = e.target.value;
    const seeded = !hasLocalDraft && settledDefiniteError ? settledDefiniteError : null;
    if (seeded) {
      setMode(field === 'mode' ? nextValue : seeded.mode || 'replenish');
      setDelta(field === 'delta' ? nextValue : seeded.delta || '');
      setReason(field === 'reason' ? nextValue : seeded.reason || '');
      setHasLocalDraft(true);
    } else {
      if (field === 'mode') setMode(nextValue);
      else if (field === 'delta') setDelta(nextValue);
      else setReason(nextValue);
    }
    clearPendingStockDefiniteError(generation, variantId);
    setValidationError('');
    if (mutation.error || submittedOperationId === operationId) {
      setOperationId(crypto.randomUUID());
      setSubmittedOperationId(null);
      mutation.reset();
    }
  };

  const handleStartNewCommand = () => {
    if (isInFlight || mutation.isPending || !isUncertain || !storedCommand) return;
    if (!abandonPendingStockCommand(generation, variantId, storedCommand.operationId)) return;
    clearPendingStockDefiniteError(generation, variantId);
    setHasLocalDraft(false);
    setSubmittedOperationId(null);
    setMode('replenish');
    setDelta('');
    setReason('');
    setOperationId(crypto.randomUUID());
    setValidationError('');
    mutation.reset();
  };

  let previewAfter = null;
  let previewBelowFloor = false;
  if (variant?.onHand != null && NONZERO_INT.test(displayDelta.trim()) && isWithinJavaLong(displayDelta.trim())) {
    if (activeMode === 'replenish' && POSITIVE_INT.test(displayDelta.trim())) {
      try {
        previewAfter = (BigInt(variant.onHand) + BigInt(displayDelta.trim())).toString();
      } catch {
        previewAfter = null;
      }
    } else if (activeMode === 'correct') {
      try {
        const afterBig = BigInt(variant.onHand) + BigInt(displayDelta.trim());
        previewAfter = afterBig.toString();
        if (variant?.reserved != null && afterBig < BigInt(variant.reserved)) {
          previewBelowFloor = true;
        }
      } catch {
        previewAfter = null;
      }
    }
  }

  const isMutationBlocked =
    variant?.productStatus === 'ARCHIVED' || variant?.stockStatus === 'UNAVAILABLE';

  return (
    <Dialog
      open
      title="Cập nhật tồn kho biến thể"
      dismissible={!isInFlight}
      onClose={handleCloseDialog}
      maxWidth={620}
    >
      <form className="admin-form" onSubmit={submit} noValidate>
        <div>
          <h3>{variant?.productName || 'Biến thể'}</h3>
          <p className="admin-helper">
            SKU: <strong>{variant?.sku || variantId}</strong> · Trạng thái:{' '}
            {STOCK_STATUS_LABELS[variant?.stockStatus] || variant?.stockStatus || '—'}
          </p>
        </div>

        <div className="admin-stock-summary">
          <span>Hiện có <strong>{variant?.onHand ?? '—'}</strong></span>
          <span>Đã giữ chỗ <strong>{variant?.reserved ?? '—'}</strong></span>
          <span>Có thể bán <strong>{variant?.available ?? '—'}</strong></span>
        </div>

        {isInFlight && storedCommand && (
          <Alert>
            <p style={{ margin: 0 }}>
              Thao tác <code>{storedCommand.operationId}</code> đang được gửi lên máy chủ. Hệ thống tạm khóa việc gửi lại và tạo thao tác mới cho đến khi có kết quả.
            </p>
          </Alert>
        )}

        {isUncertain && storedCommand && (
          <Alert>
            <p style={{ margin: 0 }}>
              Chưa rõ máy chủ đã ghi nhận thao tác <code>{storedCommand.operationId}</code> hay chưa. Hệ thống đã giữ lại mã thao tác và khóa các ô nhập để tránh ghi nhận trùng khi thử lại (kể cả khi đóng hộp thoại).
            </p>
          </Alert>
        )}

        <FormField
          as="select"
          label="Loại thao tác"
          value={activeMode}
          disabled={isLocked}
          onChange={handleFieldChange('mode')}
        >
          <option value="replenish">Nhập kho bổ sung (POST /replenishments)</option>
          <option value="correct">Điều chỉnh kiểm kê +/- (POST /corrections)</option>
        </FormField>

        <FormField
          label={activeMode === 'replenish' ? 'Số lượng nhập thêm *' : 'Mức thay đổi (+/-) *'}
          placeholder={activeMode === 'replenish' ? 'Ví dụ: 15' : 'Ví dụ: -2 hoặc 5'}
          value={displayDelta}
          disabled={isLocked}
          onChange={handleFieldChange('delta')}
          required
        />

        {previewAfter !== null && (
          <p className="admin-stock-result">
            Dự kiến hiện có sau thao tác: <strong>{previewAfter}</strong>
            {previewBelowFloor ? ' (Thấp hơn lượng đang giữ chỗ — máy chủ sẽ từ chối)' : ''}
          </p>
        )}

        <FormField
          as="textarea"
          rows={3}
          label={activeMode === 'correct' ? 'Lý do điều chỉnh *' : 'Ghi chú nhập kho (không bắt buộc)'}
          value={displayReason}
          disabled={isLocked}
          onChange={handleFieldChange('reason')}
          required={activeMode === 'correct'}
        />

        {detailQuery.error && (
          <AdminErrorAlert error={detailQuery.error} onRetry={() => detailQuery.refetch()} />
        )}
        {validationError && <AdminErrorAlert error={validationError} />}
        {effectiveError && (
          <AdminErrorAlert error={effectiveError} onReload={() => detailQuery.refetch()} />
        )}

        <div className="admin-actions">
          <button
            type="button"
            className="admin-text-link"
            onClick={() => detailQuery.refetch()}
            disabled={detailQuery.isFetching || isInFlight}
          >
            {detailQuery.isFetching ? 'Đang tải lại…' : 'Tải lại số liệu tồn kho'}
          </button>
        </div>

        <div className="admin-dialog-actions">
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={isInFlight}
            onClick={handleCloseDialog}
          >
            Hủy
          </Button>
          {isUncertain && !isInFlight && (
            <Button
              type="button"
              size="compact"
              emphasis="outline"
              onClick={handleStartNewCommand}
            >
              Bắt đầu thao tác mới
            </Button>
          )}
          <Button type="submit" size="compact" disabled={isInFlight || (!isUncertain && isMutationBlocked)}>
            {isInFlight
              ? 'Đang lưu…'
              : isUncertain
                ? 'Thử lại cùng mã thao tác'
                : 'Xác nhận'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
