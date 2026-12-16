import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import {
  approveAdminCancellationRequest,
  listAdminCancellationRequests,
  rejectAdminCancellationRequest,
} from '../../../api/adminCancellationRequests';
import useAuth from '../../../hooks/useAuth';
import {
  CANCELLATION_STATE_LABELS,
  CANCELLATION_STATE_TONES,
  formatDateTime,
  money,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const VALID_STATES = new Set(['REQUESTED', 'REFUNDED', 'REJECTED']);

export default function LiveCancellationRequestsScreen() {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 2_147_483_647,
  });

  const [decision, setDecision] = useState(null); // { mode: 'approve' | 'reject', item }
  const [rejectReason, setRejectReason] = useState('');
  const [formError, setFormError] = useState('');

  const rawStatus = params.get('status') || '';
  const status = VALID_STATES.has(rawStatus) ? rawStatus : '';
  const hasPageError = invalidPage || invalidOffset;

  const listQuery = useQuery({
    queryKey: [
      'admin',
      'cancellation-requests',
      'list',
      generation,
      { page: requestedPage - 1, size, status },
    ],
    queryFn: ({ signal }) =>
      listAdminCancellationRequests(
        {
          page: requestedPage - 1,
          size,
          status: status || undefined,
        },
        { signal },
      ),
    enabled: !hasPageError,
    retry: false,
  });

  const approveMutation = useMutation({
    mutationFn: (requestId) => approveAdminCancellationRequest(requestId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'cancellation-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sales'] });
      const creditText = updated?.creditedVnd != null ? ` (${money(updated.creditedVnd)} vào ví điểm)` : '';
      notify(`Đã duyệt yêu cầu hủy đơn ${updated?.orderNumber || `#${updated?.orderId}`}${creditText}.`);
      setDecision(null);
      setRejectReason('');
      setFormError('');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ requestId, reason }) => rejectAdminCancellationRequest(requestId, { reason }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'cancellation-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      notify(`Đã từ chối yêu cầu hủy đơn ${updated?.orderNumber || `#${updated?.orderId}`}.`);
      setDecision(null);
      setRejectReason('');
      setFormError('');
    },
  });

  const busy = approveMutation.isPending || rejectMutation.isPending;
  const activeError = decision?.mode === 'approve' ? approveMutation.error : rejectMutation.error;

  const openDecision = (mode, item) => {
    approveMutation.reset();
    rejectMutation.reset();
    setRejectReason('');
    setFormError('');
    setDecision({ mode, item });
  };

  const closeDecision = () => {
    if (busy) return;
    approveMutation.reset();
    rejectMutation.reset();
    setDecision(null);
    setRejectReason('');
    setFormError('');
  };

  const handleSubmitDecision = (e) => {
    e.preventDefault();
    if (!decision?.item || busy) return;
    if (decision.mode === 'approve') {
      approveMutation.mutate(decision.item.id);
      return;
    }
    const trimmed = rejectReason.trim();
    if (trimmed && ([...trimmed].length > 500 || trimmed.includes('\u0000'))) {
      setFormError('Lý do từ chối tối đa 500 ký tự và không chứa ký tự NUL.');
      return;
    }
    rejectMutation.mutate({ requestId: decision.item.id, reason: trimmed });
  };

  const data = listQuery.data;
  const rows = data?.items || [];
  const totalElements = data?.totalElements ?? 0;
  const showPagination = !hasPageError && !listQuery.error && (totalElements > 0 || requestedPage > 1);

  return (
    <>
      <PageHeading
        title="Yêu cầu hủy đơn đã thanh toán (VNPAY)"
        description="Phê duyệt yêu cầu hủy đơn hàng VNPAY sẽ hủy đơn, nhả giữ chỗ kho và hoàn toàn bộ giá trị đã thanh toán vào ví điểm của khách hàng."
      >
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => listQuery.refetch()}
          disabled={listQuery.isFetching || hasPageError}
        >
          {listQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
        <Link className="admin-link-button admin-link-button--outline" to="/admin/orders">
          Danh sách đơn hàng
        </Link>
      </PageHeading>

      <div className="admin-tabs" aria-label="Lọc trạng thái yêu cầu hủy">
        {[
          ['', 'Tất cả'],
          ['REQUESTED', 'Chờ duyệt'],
          ['REFUNDED', 'Đã duyệt & hoàn điểm'],
          ['REJECTED', 'Đã từ chối'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => update('status', key)}
          >
            {label}
          </button>
        ))}
      </div>

      <Panel
        title="Danh sách yêu cầu hủy đơn"
        actions={!hasPageError ? <Badge tone="brand">{totalElements} yêu cầu</Badge> : null}
      >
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

        {!hasPageError && listQuery.error && (
          <AdminErrorAlert
            error={listQuery.error}
            onReload={() => listQuery.refetch()}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {!hasPageError && !listQuery.error && (
          listQuery.isPending ? (
            <div className="admin-loading" role="status">Đang tải danh sách yêu cầu hủy…</div>
          ) : rows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn yêu cầu' : 'Chưa có yêu cầu hủy phù hợp'}
              description="Các yêu cầu hủy đơn hàng đã thanh toán VNPAY từ khách hàng sẽ xuất hiện tại đây."
            >
              <div className="admin-actions">
                {requestedPage > 1 && (
                  <Button size="compact" onClick={() => update('page', '')}>
                    Quay về trang 1
                  </Button>
                )}
                {status && (
                  <Button size="compact" emphasis="outline" onClick={clear}>
                    Xem tất cả
                  </Button>
                )}
              </div>
            </Empty>
          ) : (
            <AdminTable
              label="Danh sách yêu cầu hủy đơn VNPAY"
              columns={[
                { label: 'Yêu cầu / Đơn hàng' },
                { label: 'Lý do khách hàng' },
                { label: 'Thời gian gửi' },
                { label: 'Trạng thái & Kết quả' },
                { label: 'Thao tác' },
              ]}
            >
              {rows.map((item) => {
                const isOpen = item.state === 'REQUESTED';
                return (
                  <tr key={item.id}>
                    <td>
                      <Link className="admin-text-link" to={`/admin/orders/${item.orderId}`}>
                        {item.orderNumber || `Đơn #${item.orderId}`}
                      </Link>
                      <small className="admin-block-muted">
                        Yêu cầu #{item.id} · Order ID #{item.orderId}
                      </small>
                    </td>
                    <td>
                      <span>{item.reason || '—'}</span>
                      {item.rejectionReason && (
                        <small className="admin-block-muted">
                          Lý do từ chối: {item.rejectionReason}
                        </small>
                      )}
                    </td>
                    <td>{formatDateTime(item.requestedAt)}</td>
                    <td>
                      <Badge tone={CANCELLATION_STATE_TONES[item.state] || 'neutral'}>
                        {CANCELLATION_STATE_LABELS[item.state] || item.state}
                      </Badge>
                      {item.creditedVnd != null && (
                        <small className="admin-block-muted">
                          Đã hoàn ví điểm: <strong>{money(item.creditedVnd)}</strong>
                        </small>
                      )}
                      {item.decidedAt && (
                        <small className="admin-block-muted">
                          Xử lý {formatDateTime(item.decidedAt)}
                          {item.decidedByAdminId != null ? ` · Admin #${item.decidedByAdminId}` : ''}
                        </small>
                      )}
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <Link className="admin-text-link" to={`/admin/orders/${item.orderId}`}>
                          Xem đơn
                        </Link>
                        {isOpen && (
                          <>
                            <button
                              type="button"
                              onClick={() => openDecision('approve', item)}
                            >
                              Duyệt hoàn điểm
                            </button>
                            <button
                              type="button"
                              onClick={() => openDecision('reject', item)}
                            >
                              Từ chối
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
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

      <Dialog
        open={Boolean(decision)}
        title={
          decision?.mode === 'approve'
            ? `Duyệt hủy & hoàn điểm cho ${decision?.item?.orderNumber || `#${decision?.item?.orderId}`}?`
            : `Từ chối yêu cầu hủy đơn ${decision?.item?.orderNumber || `#${decision?.item?.orderId}`}?`
        }
        onClose={closeDecision}
        dismissible={!busy}
      >
        <form className="admin-form" onSubmit={handleSubmitDecision} noValidate>
          {decision?.item && (
            <dl className="admin-key-values">
              <div>
                <dt>Mã yêu cầu</dt>
                <dd>#{decision.item.id}</dd>
              </div>
              <div>
                <dt>Đơn hàng</dt>
                <dd>{decision.item.orderNumber || `#${decision.item.orderId}`}</dd>
              </div>
              <div>
                <dt>Lý do khách hàng</dt>
                <dd>{decision.item.reason || '—'}</dd>
              </div>
            </dl>
          )}

          {decision?.mode === 'approve' ? (
            <p className="admin-info">
              Khi phê duyệt, hệ thống sẽ chuyển đơn hàng sang <strong>Đã hủy</strong>, giải phóng tồn kho đang giữ chỗ và <strong>cộng hoàn bộ số tiền đã thanh toán vào ví điểm</strong> của khách hàng (không gọi cổng VNPAY). Thao tác không thể hoàn tác.
            </p>
          ) : (
            <FormField
              as="textarea"
              label="Lý do từ chối (tùy chọn)"
              placeholder="Nhập lý do từ chối gửi lại cho khách hàng (tối đa 500 ký tự)…"
              maxLength={500}
              rows={3}
              value={rejectReason}
              disabled={busy}
              onChange={(e) => {
                setRejectReason(e.target.value);
                setFormError('');
                if (rejectMutation.error) rejectMutation.reset();
              }}
            />
          )}

          {formError && <Alert>{formError}</Alert>}
          {activeError && (
            <AdminErrorAlert
              error={activeError}
              onRetry={() => {
                approveMutation.reset();
                rejectMutation.reset();
                listQuery.refetch();
              }}
              retryLabel="Tải lại danh sách"
            />
          )}

          <div className="admin-dialog-actions">
            <Button
              type="button"
              size="compact"
              emphasis="outline"
              disabled={busy}
              onClick={closeDecision}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              size="compact"
              intent={decision?.mode === 'reject' ? 'danger' : 'brand'}
              loading={busy}
            >
              {decision?.mode === 'approve' ? 'Xác nhận duyệt & hoàn điểm' : 'Xác nhận từ chối'}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
