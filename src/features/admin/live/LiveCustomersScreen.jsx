import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import {
  getAdminCustomer,
  listAdminCustomers,
  reactivateAdminCustomer,
  suspendAdminCustomer,
} from '../../../api/adminCustomers';
import {
  cashOutAdminCustomerPoints,
  createCashOutIdempotencyKey,
  getAdminCustomerPoints,
} from '../../../api/adminPoints';
import useAuth from '../../../hooks/useAuth';
import {
  ACCOUNT_STATUS_LABELS,
  ACCOUNT_STATUS_TONES,
  dateInputToUtcEndExclusive,
  dateInputToUtcStart,
  formatDateTime,
  hasIsoControlChar,
  isValidPositiveLongId,
  money,
  POINT_ENTRY_TYPE_LABELS,
  POINT_ENTRY_TYPE_TONES,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';
import {
  abandonPendingCashOutCommand,
  clearPendingCashOutCommandsForOtherGenerations,
  clearPendingCashOutDefiniteError,
  clearPendingCashOutSuccess,
  executePendingCashOutCommand,
  getPendingCashOutCommand,
  getPendingCashOutDefiniteError,
  getPendingCashOutSuccess,
  subscribePendingCashOutCommand,
} from './pendingCashOutCommands';

const SEARCH_FIELDS = [
  ['displayName', 'Tên hiển thị', 100],
  ['email', 'Email', 254],
  ['username', 'Username', 50],
  ['phone', 'Số điện thoại', 20],
  ['id', 'ID khách hàng', 19],
];

const FIELD_MAX_LENGTH = Object.fromEntries(SEARCH_FIELDS.map(([key, , max]) => [key, max]));
const VALID_ACCOUNT_STATUSES = new Set(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BANNED']);

function formatAbsVnd(raw) {
  const clean = String(raw ?? '0').trim().replace(/^-/, '');
  return money(clean || '0');
}

function CustomerCashOutDialog({ customer, balanceVnd, onClose, onCompleted }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const userId = String(customer.id);

  const pendingCommand = useSyncExternalStore(
    subscribePendingCashOutCommand,
    () => getPendingCashOutCommand(generation, userId),
  );
  const settledError = useSyncExternalStore(
    subscribePendingCashOutCommand,
    () => getPendingCashOutDefiniteError(generation, userId),
  );
  const settledSuccess = useSyncExternalStore(
    subscribePendingCashOutCommand,
    () => getPendingCashOutSuccess(generation, userId),
  );

  const observedPendingKeyRef = useRef(
    pendingCommand?.status === 'pending' ? pendingCommand.idempotencyKey : null,
  );
  const callbacksRef = useRef({ notify, onCompleted, onClose });
  useEffect(() => {
    callbacksRef.current = { notify, onCompleted, onClose };
  }, [notify, onCompleted, onClose]);

  const [amountInput, setAmountInput] = useState(
    () => pendingCommand?.amountVnd || settledError?.amountVnd || '',
  );
  const [note, setNote] = useState(
    () => pendingCommand?.note || settledError?.note || '',
  );
  const [formError, setFormError] = useState('');

  useEffect(() => {
    clearPendingCashOutCommandsForOtherGenerations(generation);
  }, [generation]);

  useEffect(() => {
    if (pendingCommand?.status === 'pending') {
      observedPendingKeyRef.current = pendingCommand.idempotencyKey;
    }
  }, [pendingCommand]);

  useEffect(() => {
    if (!settledSuccess || observedPendingKeyRef.current !== settledSuccess.idempotencyKey) return;
    observedPendingKeyRef.current = null;
    const claimed = clearPendingCashOutSuccess(generation, userId, settledSuccess.idempotencyKey);
    if (!claimed) return;
    const { notify: notifyFn, onCompleted: onCompletedFn, onClose: onCloseFn } = callbacksRef.current;
    notifyFn(`Đã ghi nhận rút tiền mặt ${formatAbsVnd(settledSuccess.result?.amountVnd)}.`);
    onCompletedFn?.();
    onCloseFn();
  }, [generation, settledSuccess, userId]);

  const cashOutMutation = useMutation({
    mutationFn: (command) =>
      executePendingCashOutCommand({
        generation,
        userId,
        command,
        executor: async (snap) => {
          const result = await cashOutAdminCustomerPoints(userId, {
            amountVnd: snap.amountVnd,
            note: snap.note,
            idempotencyKey: snap.idempotencyKey,
          });
          queryClient.invalidateQueries({ queryKey: ['admin', 'customers', 'points', userId] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'sales'] });
          return result;
        },
      }),
    onSuccess: (result, command) => {
      observedPendingKeyRef.current = null;
      const claimed = clearPendingCashOutSuccess(generation, userId, command.idempotencyKey);
      if (!claimed) return;
      notify(`Đã ghi nhận rút tiền mặt ${formatAbsVnd(result?.amountVnd)}.`);
      onCompleted?.();
      onClose();
    },
  });

  const isInFlight = pendingCommand?.status === 'pending' || cashOutMutation.isPending;
  const isUncertain = pendingCommand?.status === 'uncertain';
  const displayedAmount =
    (isInFlight || isUncertain) && pendingCommand ? pendingCommand.amountVnd : amountInput;
  const displayedNote =
    (isInFlight || isUncertain) && pendingCommand ? pendingCommand.note : note;
  const activeError = isUncertain
    ? pendingCommand.error
    : settledError?.error || cashOutMutation.error;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isInFlight) return;
    if (isUncertain) {
      cashOutMutation.mutate({
        idempotencyKey: pendingCommand.idempotencyKey,
        amountVnd: pendingCommand.amountVnd,
        note: pendingCommand.note,
      });
      return;
    }

    const cleanAmount = amountInput.trim();
    if (!isValidPositiveLongId(cleanAmount)) {
      setFormError('Số tiền rút phải là số nguyên dương hợp lệ (VND).');
      return;
    }
    if (balanceVnd != null && BigInt(cleanAmount) > BigInt(String(balanceVnd))) {
      setFormError(`Số tiền rút (${money(cleanAmount)}) vượt quá số dư hiện tại (${money(balanceVnd)}).`);
      return;
    }
    const cleanNote = note.trim();
    if (!cleanNote || [...cleanNote].length > 500 || cleanNote.includes('\u0000')) {
      setFormError('Ghi chú rút tiền là bắt buộc (1–500 ký tự, không chứa ký tự NUL).');
      return;
    }
    clearPendingCashOutDefiniteError(generation, userId);
    setFormError('');
    cashOutMutation.mutate({
      idempotencyKey: createCashOutIdempotencyKey(),
      amountVnd: cleanAmount,
      note: cleanNote,
    });
  };

  const handleAbandonUncertain = () => {
    if (!isUncertain) return;
    abandonPendingCashOutCommand(generation, userId, pendingCommand.idempotencyKey);
    cashOutMutation.reset();
    setFormError('');
  };

  const handleClose = () => {
    if (isInFlight) return;
    clearPendingCashOutDefiniteError(generation, userId);
    onClose();
  };

  return (
    <Dialog
      open
      title="Ghi nhận rút tiền mặt từ ví điểm"
      onClose={handleClose}
      dismissible={!isInFlight}
    >
      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        <p>
          Khách hàng: <strong>{customer.displayName || customer.username}</strong> (@{customer.username}) · Số dư hiện tại:{' '}
          <strong>{money(balanceVnd ?? 0)}</strong>
        </p>

        {isUncertain && (
          <Alert>
            <strong>Chưa rõ máy chủ đã ghi nhận giao dịch rút tiền trước đó hay chưa.</strong>
            <p style={{ margin: '6px 0 0' }}>
              Các ô nhập đã được khóa với mã khóa lặp lại (<code>{pendingCommand.idempotencyKey}</code>) để tránh trừ điểm 2 lần. Hãy bấm &ldquo;Thử lại cùng Idempotency-Key&rdquo; hoặc kiểm tra sổ cái điểm trước khi bắt đầu giao dịch mới.
            </p>
          </Alert>
        )}

        <FormField
          label="Số tiền rút (VND) *"
          type="text"
          inputMode="numeric"
          placeholder="Vd: 100000"
          value={displayedAmount}
          disabled={isInFlight || isUncertain}
          onChange={(e) => {
            setAmountInput(e.target.value);
            setFormError('');
            clearPendingCashOutDefiniteError(generation, userId);
            if (cashOutMutation.error) cashOutMutation.reset();
          }}
          required
        />

        <FormField
          as="textarea"
          label="Ghi chú biên nhận tại cửa hàng *"
          placeholder="Vd: Đã trao tiền mặt tại chi nhánh Quận 1, phiếu chi #PC-2026-01"
          maxLength={500}
          rows={3}
          value={displayedNote}
          disabled={isInFlight || isUncertain}
          onChange={(e) => {
            setNote(e.target.value);
            setFormError('');
            clearPendingCashOutDefiniteError(generation, userId);
            if (cashOutMutation.error) cashOutMutation.reset();
          }}
          required
        />

        {formError && <Alert>{formError}</Alert>}
        {activeError && <AdminErrorAlert error={activeError} />}

        <div className="admin-dialog-actions">
          {isUncertain && (
            <Button
              type="button"
              size="compact"
              emphasis="outline"
              disabled={isInFlight}
              onClick={handleAbandonUncertain}
            >
              Bắt đầu thao tác mới
            </Button>
          )}
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={isInFlight}
            onClick={handleClose}
          >
            Đóng
          </Button>
          <Button type="submit" size="compact" loading={isInFlight}>
            {isUncertain ? 'Thử lại cùng Idempotency-Key' : 'Xác nhận rút tiền mặt'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CustomerPointsPanel({ customer }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const userId = String(customer.id);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [cashOutOpen, setCashOutOpen] = useState(false);

  const pendingCommand = useSyncExternalStore(
    subscribePendingCashOutCommand,
    () => getPendingCashOutCommand(generation, userId),
  );
  const backgroundSuccess = useSyncExternalStore(
    subscribePendingCashOutCommand,
    () => getPendingCashOutSuccess(generation, userId),
  );

  // Consume any cash-out that finished while the dialog was closed so reopening starts clean.
  useEffect(() => {
    if (cashOutOpen || !backgroundSuccess) return;
    const claimed = clearPendingCashOutSuccess(generation, userId, backgroundSuccess.idempotencyKey);
    if (!claimed) return;
    notify(`Đã ghi nhận rút tiền mặt ${formatAbsVnd(backgroundSuccess.result?.amountVnd)}.`);
    queryClient.invalidateQueries({ queryKey: ['admin', 'customers', 'points', userId] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'sales'] });
  }, [backgroundSuccess, cashOutOpen, generation, notify, queryClient, userId]);

  const pointsQuery = useQuery({
    queryKey: ['admin', 'customers', 'points', String(customer.id), generation, page, size],
    queryFn: ({ signal }) =>
      getAdminCustomerPoints(customer.id, { page: page - 1, size }, { signal }),
    retry: false,
  });

  const data = pointsQuery.data;
  const balanceVnd = data?.balanceVnd ?? 0;
  const ledger = data?.ledger;
  const items = ledger?.items || [];
  const totalElements = ledger?.totalElements ?? 0;
  const canCashOut =
    !pointsQuery.isPending &&
    !pointsQuery.error &&
    (BigInt(String(balanceVnd ?? 0)) > 0n || Boolean(pendingCommand));

  return (
    <Panel
      title="Ví điểm & Rút tiền mặt"
      description="Số dư điểm thưởng / hoàn tiền của khách hàng và lịch sử sổ cái (mới nhất trước)."
      actions={
        <div className="admin-actions">
          <Button
            size="compact"
            emphasis="outline"
            onClick={() => pointsQuery.refetch()}
            disabled={pointsQuery.isFetching}
          >
            {pointsQuery.isFetching ? 'Đang tải…' : 'Làm mới ví'}
          </Button>
          <Button
            size="compact"
            disabled={!canCashOut}
            title={
              !canCashOut
                ? 'Khách hàng chưa có số dư điểm để rút tiền mặt.'
                : undefined
            }
            onClick={() => setCashOutOpen(true)}
          >
            {pendingCommand?.status === 'uncertain' ? 'Tiếp tục rút tiền (chưa rõ kết quả)' : 'Rút tiền mặt'}
          </Button>
        </div>
      }
    >
      {pointsQuery.error && (
        <AdminErrorAlert
          error={pointsQuery.error}
          onReload={() => pointsQuery.refetch()}
          onRetry={() => pointsQuery.refetch()}
        />
      )}

      {!pointsQuery.error && (
        pointsQuery.isPending ? (
          <div className="admin-loading" role="status">Đang tải thông tin ví điểm…</div>
        ) : (
          <>
            <div className="admin-metrics admin-metrics--three" style={{ marginBottom: 16 }}>
              <div>
                <span>Số dư ví điểm hiện tại</span>
                <strong>{money(balanceVnd)}</strong>
                <small>1 điểm = 1 VND</small>
              </div>
              <div>
                <span>Tổng giao dịch sổ cái</span>
                <strong>{totalElements}</strong>
                <small>Không cho phép điều chỉnh cộng thủ công</small>
              </div>
              <div>
                <span>Trạng thái rút tiền</span>
                <strong>{BigInt(String(balanceVnd ?? 0)) > 0n ? 'Có thể rút' : 'Số dư 0₫'}</strong>
                <small>Yêu cầu Idempotency-Key &amp; ghi chú</small>
              </div>
            </div>

            {items.length === 0 ? (
              <Empty
                title="Chưa có giao dịch ví điểm"
                description="Các giao dịch hoàn tiền hủy đơn, dùng điểm mua hàng hoặc rút tiền mặt sẽ xuất hiện tại đây."
              />
            ) : (
              <AdminTable
                label="Sổ cái điểm khách hàng"
                columns={[
                  { label: 'Loại giao dịch' },
                  { label: 'Biến động' },
                  { label: 'Số dư sau GD' },
                  { label: 'Liên kết / Ghi chú' },
                  { label: 'Thời gian' },
                ]}
              >
                {items.map((entry) => {
                  const rawAmt = String(entry.amountVnd ?? '0');
                  const isPositive = !rawAmt.startsWith('-') && rawAmt !== '0';
                  return (
                    <tr key={entry.id}>
                      <td>
                        <Badge tone={POINT_ENTRY_TYPE_TONES[entry.type] || 'neutral'}>
                          {POINT_ENTRY_TYPE_LABELS[entry.type] || entry.type}
                        </Badge>
                      </td>
                      <td>
                        <strong>
                          {isPositive ? `+${money(entry.amountVnd)}` : money(entry.amountVnd)}
                        </strong>
                      </td>
                      <td>{money(entry.balanceAfterVnd)}</td>
                      <td>
                        {entry.orderId != null && (
                          <Link className="admin-text-link" to={`/admin/orders/${entry.orderId}`}>
                            Đơn hàng #{entry.orderId}
                          </Link>
                        )}
                        {entry.paymentId != null && (
                          <small className="admin-block-muted">Phiên TT #{entry.paymentId}</small>
                        )}
                        {entry.note && <small className="admin-block-muted">{entry.note}</small>}
                        {entry.adminId != null && (
                          <small className="admin-block-muted">Admin #{entry.adminId}</small>
                        )}
                      </td>
                      <td>{formatDateTime(entry.createdAt)}</td>
                    </tr>
                  );
                })}
              </AdminTable>
            )}

            {(totalElements > 0 || page > 1) && (
              <Pagination
                count={totalElements}
                page={page}
                size={size}
                onPage={setPage}
                onSize={(nextSize) => {
                  setSize(nextSize);
                  setPage(1);
                }}
              />
            )}
          </>
        )
      )}

      {cashOutOpen && (
        <CustomerCashOutDialog
          customer={customer}
          balanceVnd={balanceVnd}
          onClose={() => setCashOutOpen(false)}
          onCompleted={() => {
            setPage(1);
            queryClient.invalidateQueries({ queryKey: ['admin', 'customers', 'points', String(customer.id)] });
            queryClient.invalidateQueries({ queryKey: ['admin', 'sales'] });
          }}
        />
      )}
    </Panel>
  );
}

function LiveCustomerDetail({ customerId }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const location = useLocation();

  const [dialogMode, setDialogMode] = useState(null);
  const [reason, setReason] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [identityVerified, setIdentityVerified] = useState(false);
  const [caseRef, setCaseRef] = useState('');
  const [formError, setFormError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['admin', 'customers', 'detail', customerId, generation],
    queryFn: ({ signal }) => getAdminCustomer(customerId, { signal }),
    retry: false,
  });

  const suspendMutation = useMutation({
    mutationFn: (payload) => suspendAdminCustomer(customerId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
      notify('Đã tạm khóa tài khoản khách hàng.');
      setDialogMode(null);
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: (payload) => reactivateAdminCustomer(customerId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
      notify('Đã kích hoạt lại tài khoản khách hàng.');
      setDialogMode(null);
    },
  });

  const backTo = location.state?.returnTo?.startsWith('/admin/customers')
    ? location.state.returnTo
    : '/admin/customers';

  if (detailQuery.isPending) {
    return <div className="admin-loading" role="status">Đang tải thông tin khách hàng…</div>;
  }

  if (detailQuery.error) {
    return (
      <>
        <PageHeading title={`Khách hàng #${customerId}`}>
          <Link className="admin-link-button admin-link-button--outline" to={backTo}>
            Danh sách khách hàng
          </Link>
        </PageHeading>
        <AdminErrorAlert
          error={detailQuery.error}
          onReload={() => detailQuery.refetch()}
          onRetry={() => detailQuery.refetch()}
        />
      </>
    );
  }

  const customer = detailQuery.data;
  if (!customer) {
    return (
      <Empty title="Không tìm thấy khách hàng">
        <Link className="admin-text-link" to={backTo}>Về danh sách khách hàng</Link>
      </Empty>
    );
  }

  const busy = suspendMutation.isPending || reactivateMutation.isPending;

  const openDialog = (mode) => {
    suspendMutation.reset();
    reactivateMutation.reset();
    setReason('');
    setInternalNote('');
    setIdentityVerified(false);
    setCaseRef('');
    setFormError('');
    setDialogMode(mode);
  };

  const closeDialog = () => {
    if (busy) return;
    suspendMutation.reset();
    reactivateMutation.reset();
    setDialogMode(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (dialogMode === 'SUSPENDED') {
      const cleanReason = reason.trim();
      const cleanNote = internalNote.trim();
      if (!cleanReason || [...cleanReason].length > 500 || cleanReason.includes('\u0000')) {
        setFormError('Lý do tạm khóa bắt buộc, tối đa 500 ký tự và không chứa ký tự NUL.');
        return;
      }
      if (!cleanNote || [...cleanNote].length > 500 || cleanNote.includes('\u0000')) {
        setFormError('Ghi chú nội bộ bắt buộc, tối đa 500 ký tự và không chứa ký tự NUL.');
        return;
      }
      suspendMutation.mutate({ reason: cleanReason, internalNote: cleanNote });
      return;
    }

    if (dialogMode === 'ACTIVE') {
      const cleanRef = caseRef.trim();
      if (!identityVerified) {
        setFormError('Cần xác nhận đã kiểm tra danh tính khách hàng.');
        return;
      }
      if (!cleanRef || [...cleanRef].length > 128 || hasIsoControlChar(cleanRef)) {
        setFormError('Mã hồ sơ xác minh bắt buộc (1–128 ký tự, không chứa ký tự điều khiển).');
        return;
      }
      reactivateMutation.mutate({
        identityVerified: true,
        verificationCaseReference: cleanRef,
      });
    }
  };

  const activeError =
    dialogMode === 'SUSPENDED' ? suspendMutation.error : reactivateMutation.error;

  return (
    <>
      <PageHeading
        title={customer.displayName || customer.username}
        description={`ID #${customer.id} · @${customer.username} · Tham gia ${formatDateTime(customer.joinedAt)}`}
      >
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => detailQuery.refetch()}
          disabled={detailQuery.isFetching}
        >
          {detailQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
        <Link className="admin-link-button admin-link-button--outline" to={backTo}>
          Danh sách khách hàng
        </Link>
      </PageHeading>

      <div className="admin-split">
        <Panel title="Thông tin tài khoản">
          <dl className="admin-key-values">
            <div>
              <dt>ID tài khoản</dt>
              <dd>#{customer.id}</dd>
            </div>
            <div>
              <dt>Tên hiển thị</dt>
              <dd>{customer.displayName || '—'}</dd>
            </div>
            <div>
              <dt>Username</dt>
              <dd>@{customer.username}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{customer.email || '—'}</dd>
            </div>
            <div>
              <dt>Số điện thoại</dt>
              <dd>{customer.phoneNumber || 'Chưa cập nhật'}</dd>
            </div>
            <div>
              <dt>Ngày tham gia</dt>
              <dd>{formatDateTime(customer.joinedAt)}</dd>
            </div>
            <div>
              <dt>Xác minh email</dt>
              <dd>{customer.emailVerifiedAt ? formatDateTime(customer.emailVerifiedAt) : 'Chưa xác minh'}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Trạng thái tài khoản">
          <div className="admin-form">
            <div>
              <Badge tone={ACCOUNT_STATUS_TONES[customer.status] || 'neutral'}>
                {ACCOUNT_STATUS_LABELS[customer.status] || customer.status}
              </Badge>
            </div>

            {customer.status === 'ACTIVE' && (
              <Button
                size="compact"
                emphasis="outline"
                intent="danger"
                onClick={() => openDialog('SUSPENDED')}
              >
                Tạm khóa tài khoản
              </Button>
            )}

            {customer.status === 'SUSPENDED' && (
              <Button size="compact" onClick={() => openDialog('ACTIVE')}>
                Kích hoạt lại tài khoản
              </Button>
            )}

            {customer.status !== 'ACTIVE' && customer.status !== 'SUSPENDED' && (
              <p className="admin-helper">
                Tài khoản ở trạng thái {ACCOUNT_STATUS_LABELS[customer.status] || customer.status} không thể tạm khóa hoặc kích hoạt lại tại đây.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <CustomerPointsPanel customer={customer} />

      <Dialog
        open={Boolean(dialogMode)}
        title={dialogMode === 'SUSPENDED' ? 'Tạm khóa tài khoản khách hàng?' : 'Kích hoạt lại tài khoản?'}
        onClose={closeDialog}
        dismissible={!busy}
      >
        <form className="admin-form" onSubmit={handleSubmit} noValidate>
          <p>
            Khách hàng: <strong>{customer.displayName || customer.username}</strong> (@{customer.username})
          </p>

          {dialogMode === 'SUSPENDED' ? (
            <>
              <FormField
                label="Lý do tạm khóa *"
                placeholder="Vd: Phát hiện giao dịch bất thường"
                maxLength={500}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFormError('');
                  if (suspendMutation.error) suspendMutation.reset();
                }}
                required
              />
              <FormField
                as="textarea"
                label="Ghi chú nội bộ *"
                placeholder="Ghi chú chi tiết cho đội ngũ vận hành (1–500 ký tự)…"
                maxLength={500}
                value={internalNote}
                onChange={(e) => {
                  setInternalNote(e.target.value);
                  setFormError('');
                  if (suspendMutation.error) suspendMutation.reset();
                }}
                rows={3}
                required
              />
            </>
          ) : (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={identityVerified}
                  onChange={(e) => {
                    setIdentityVerified(e.target.checked);
                    setFormError('');
                    if (reactivateMutation.error) reactivateMutation.reset();
                  }}
                />
                <span>Tôi xác nhận đã xác minh danh tính khách hàng</span>
              </label>
              <FormField
                label="Mã hồ sơ xác minh *"
                placeholder="Vd: CASE-2026-001"
                hint="Mã hồ sơ duy nhất cho mỗi lần mở khóa khách hàng (1–128 ký tự)."
                maxLength={128}
                value={caseRef}
                onChange={(e) => {
                  setCaseRef(e.target.value);
                  setFormError('');
                  if (reactivateMutation.error) reactivateMutation.reset();
                }}
                required
              />
            </>
          )}

          {formError && <Alert>{formError}</Alert>}
          {activeError && (
            <AdminErrorAlert
              error={activeError}
              onRetry={() => {
                suspendMutation.reset();
                reactivateMutation.reset();
                detailQuery.refetch();
              }}
              retryLabel="Tải lại hồ sơ"
            />
          )}

          <div className="admin-dialog-actions">
            <Button
              type="button"
              size="compact"
              emphasis="outline"
              disabled={busy}
              onClick={closeDialog}
            >
              Giữ nguyên
            </Button>
            <Button
              type="submit"
              size="compact"
              intent={dialogMode === 'SUSPENDED' ? 'danger' : 'brand'}
              loading={busy}
            >
              {dialogMode === 'SUSPENDED' ? 'Xác nhận tạm khóa' : 'Xác nhận kích hoạt'}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export default function LiveCustomersScreen() {
  const { customerId } = useParams();
  const { generation } = useAuth();
  const location = useLocation();
  const { params, update, updateMany, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 2_147_483_647,
  });

  const field = SEARCH_FIELDS.some(([k]) => k === params.get('field'))
    ? params.get('field')
    : 'displayName';
  const q = (params.get('q') || '').trim();
  const rawStatus = params.get('status') || '';
  const status = VALID_ACCOUNT_STATUSES.has(rawStatus) ? rawStatus : '';
  const fromDate = params.get('from') || '';
  const toDate = params.get('to') || '';
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest';

  const search = useUrlSyncedInput(
    q,
    (nextQ) => update('q', nextQ),
    { navigationKey: `${location.key}|${location.search}` },
  );

  const handleClear = () => {
    search.reset();
    clear();
  };

  const maxLen = FIELD_MAX_LENGTH[field] || 100;
  const invalidId = Boolean(field === 'id' && q && !isValidPositiveLongId(q));
  const invalidSearchLength = Boolean(
    q && (field !== 'id' && ([...q].length > maxLen || q.includes('\u0000'))),
  );
  const rawFromIso = dateInputToUtcStart(fromDate);
  const rawToIso = dateInputToUtcEndExclusive(toDate);
  const invalidDateInput = Boolean((fromDate && !rawFromIso) || (toDate && !rawToIso));
  const invalidDateRange = Boolean(
    !invalidDateInput && rawFromIso && rawToIso && rawFromIso >= rawToIso,
  );
  const fromIso = !invalidDateInput && !invalidDateRange ? rawFromIso : null;
  const toIso = !invalidDateInput && !invalidDateRange ? rawToIso : null;
  const hasPageError = invalidPage || invalidOffset;
  const hasValidationError =
    invalidId || invalidSearchLength || invalidDateRange || invalidDateInput || hasPageError;

  const listQuery = useQuery({
    queryKey: [
      'admin',
      'customers',
      'list',
      generation,
      { page: requestedPage - 1, size, field, q, status, fromIso, toIso, sort },
    ],
    queryFn: ({ signal }) =>
      listAdminCustomers(
        {
          page: requestedPage - 1,
          size,
          sort,
          status: status || undefined,
          from: fromIso || undefined,
          to: toIso || undefined,
          ...(q ? { [field]: q } : {}),
        },
        { signal },
      ),
    enabled: !customerId && !hasValidationError,
    retry: false,
  });

  if (customerId) {
    return <LiveCustomerDetail key={customerId} customerId={customerId} />;
  }

  const data = listQuery.data;
  const rows = data?.items || [];
  const totalElements = data?.totalElements ?? 0;
  const returnTo = `${location.pathname}${location.search}`;
  const hasFilters = Boolean(q || search.value || status || fromDate || toDate || sort !== 'newest');
  const activeFieldLabel = SEARCH_FIELDS.find(([k]) => k === field)?.[1].toLowerCase();
  const showPagination = !hasValidationError && !listQuery.error && (totalElements > 0 || requestedPage > 1);

  return (
    <>
      <PageHeading title="Quản lý khách hàng">
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => listQuery.refetch()}
          disabled={listQuery.isFetching || hasValidationError}
        >
          {listQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
      </PageHeading>

      <Panel
        title="Danh sách khách hàng"
        description="Bộ lọc tìm kiếm khớp chính xác theo trường đã chọn (Tên hiển thị phân biệt chữ hoa/thường)."
        actions={!hasValidationError ? <Badge tone="brand">{totalElements} tài khoản</Badge> : null}
      >
        <div className="admin-toolbar">
          <select
            aria-label="Trường tìm kiếm"
            value={field}
            onChange={(e) => {
              search.reset();
              updateMany({ field: e.target.value, q: '' });
            }}
          >
            {SEARCH_FIELDS.map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <input
            className="admin-search-input"
            aria-label="Từ khóa tìm khách hàng"
            placeholder={`Nhập chính xác ${activeFieldLabel}…`}
            maxLength={maxLen}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                search.commitNow();
              }
            }}
          />
          <select
            aria-label="Trạng thái tài khoản"
            value={status}
            onChange={(e) => update('status', e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="INACTIVE">Chưa kích hoạt</option>
            <option value="SUSPENDED">Tạm khóa</option>
            <option value="BANNED">Đã cấm</option>
          </select>
          <label>
            Tham gia từ{' '}
            <input
              type="date"
              aria-label="Tham gia từ ngày"
              value={fromDate}
              onChange={(e) => update('from', e.target.value)}
            />
          </label>
          <label>
            Đến{' '}
            <input
              type="date"
              aria-label="Tham gia đến ngày"
              value={toDate}
              onChange={(e) => update('to', e.target.value)}
            />
          </label>
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => update('sort', e.target.value)}
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
          </select>
          {hasFilters && (
            <Button size="compact" emphasis="outline" onClick={handleClear}>
              Xóa bộ lọc
            </Button>
          )}
        </div>

        {invalidId && (
          <Alert>ID khách hàng phải là số nguyên dương hợp lệ (tối đa 9223372036854775807).</Alert>
        )}
        {invalidSearchLength && (
          <Alert>Giá trị tìm kiếm vượt quá độ dài tối đa ({maxLen} ký tự) hoặc chứa ký tự không hợp lệ.</Alert>
        )}
        {invalidDateRange && <Alert>Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</Alert>}
        {invalidDateInput && (
          <Alert>Ngày lọc nằm ngoài khoảng thời gian hợp lệ (hỗ trợ năm 0001–9999).</Alert>
        )}
        {hasPageError && (
          <Alert>
            {invalidOffset
              ? 'Vị trí trang vượt quá giới hạn truy vấn của hệ thống.'
              : 'Tham số trang không hợp lệ.'}{' '}
            <button type="button" className="admin-text-link" onClick={() => update('page', '')}>
              Quay về trang 1
            </button>
          </Alert>
        )}

        {!hasValidationError && listQuery.error && (
          <AdminErrorAlert
            error={listQuery.error}
            onReload={() => listQuery.refetch()}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {!hasValidationError && !listQuery.error && (
          listQuery.isPending ? (
            <div className="admin-loading" role="status">Đang tải danh sách khách hàng…</div>
          ) : rows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn khách hàng' : 'Không có khách hàng phù hợp'}
              description="Kiểm tra khớp chính xác từ khóa hoặc xóa bộ lọc."
            >
              <div className="admin-actions">
                {requestedPage > 1 && (
                  <Button size="compact" onClick={() => update('page', '')}>
                    Quay về trang 1
                  </Button>
                )}
                {hasFilters && (
                  <Button size="compact" emphasis="outline" onClick={handleClear}>
                    Xóa bộ lọc
                  </Button>
                )}
              </div>
            </Empty>
          ) : (
            <AdminTable
              label="Danh sách khách hàng"
              columns={[
                { label: 'Khách hàng' },
                { label: 'Email' },
                { label: 'Ngày tham gia' },
                { label: 'Trạng thái' },
              ]}
            >
              {rows.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <Link
                      className="admin-text-link"
                      to={`/admin/customers/${customer.id}`}
                      state={{ returnTo }}
                    >
                      {customer.displayName || customer.username}
                    </Link>
                    <small className="admin-block-muted">
                      @{customer.username} · #{customer.id}
                    </small>
                  </td>
                  <td>{customer.email || '—'}</td>
                  <td>{formatDateTime(customer.joinedAt)}</td>
                  <td>
                    <Badge tone={ACCOUNT_STATUS_TONES[customer.status] || 'neutral'}>
                      {ACCOUNT_STATUS_LABELS[customer.status] || customer.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </AdminTable>
          )
        )}

        {showPagination && (
          <Pagination
            count={totalElements}
            page={requestedPage}
            size={size}
            onPage={(n) => update('page', n)}
            onSize={(n) => update('size', n)}
          />
        )}
      </Panel>
    </>
  );
}
