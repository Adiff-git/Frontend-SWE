import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import { getAdminOrder, listAdminOrders, updateAdminOrderStatus } from '../../../api/adminOrders';
import useAuth from '../../../hooks/useAuth';
import {
  dateInputToUtcEndExclusive,
  dateInputToUtcStart,
  formatDateTime,
  getOrderAllowedActions,
  money,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const VALID_ORDER_STATUSES = new Set(['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED', 'FAILED']);

const STATUS_ACTION_META = {
  CONFIRMED: {
    successNotice: 'Đã xác nhận đơn hàng.',
    dialogVerb: 'Xác nhận',
    confirmLabel: 'Xác nhận',
    helper: 'Xác nhận đơn hàng chờ xử lý để chuyển sang bước chuẩn bị giao.',
  },
  SHIPPING: {
    successNotice: 'Đã chuyển đơn hàng sang trạng thái đang giao.',
    dialogVerb: 'Chuyển sang đang giao',
    confirmLabel: 'Xác nhận đang giao',
    helper: 'Chuyển đơn đã xác nhận sang đang giao (bị chặn nếu khách đang gửi yêu cầu hủy).',
  },
  COMPLETED: {
    successNotice: 'Đã hoàn tất đơn hàng.',
    dialogVerb: 'Hoàn tất',
    confirmLabel: 'Xác nhận hoàn tất',
    helper: null,
  },
  CANCELLED: {
    successNotice: 'Đã hủy đơn hàng.',
    dialogVerb: 'Hủy',
    confirmLabel: 'Xác nhận hủy đơn',
    helper: null,
  },
};

function formatVariantOptions(options) {
  if (!options || typeof options !== 'object') return '';
  const entries = Object.entries(options);
  if (!entries.length) return '';
  return entries.map(([k, v]) => `${k}: ${v}`).join(' · ');
}

function LiveOrderDetail({ orderId }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const location = useLocation();

  const [actionType, setActionType] = useState(null);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['admin', 'orders', 'detail', orderId, generation],
    queryFn: ({ signal }) => getAdminOrder(orderId, { signal }),
    retry: false,
  });

  const statusMutation = useMutation({
    mutationFn: ({ status, cancelReason }) =>
      updateAdminOrderStatus(orderId, { status, reason: cancelReason }),
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'cancellation-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'sales'] });
      notify(STATUS_ACTION_META[status]?.successNotice || 'Đã cập nhật trạng thái đơn hàng.');
      setActionType(null);
      setReason('');
      setFormError('');
    },
  });

  const backTo = location.state?.returnTo?.startsWith('/admin/orders')
    ? location.state.returnTo
    : '/admin/orders';

  if (detailQuery.isPending) {
    return <div className="admin-loading" role="status">Đang tải chi tiết đơn hàng…</div>;
  }

  if (detailQuery.error) {
    return (
      <>
        <PageHeading title={`Đơn hàng #${orderId}`}>
          <Link className="admin-link-button admin-link-button--outline" to={backTo}>
            Về danh sách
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

  const data = detailQuery.data;
  const order = data?.order;
  const customer = data?.customer;
  const transitions = data?.transitions || [];

  if (!order) {
    return (
      <Empty title="Không tìm thấy đơn hàng">
        <Link className="admin-text-link" to={backTo}>Về danh sách đơn hàng</Link>
      </Empty>
    );
  }

  const payment = order.payment || null;
  const paymentMethod = payment?.method || null;
  const isVnpay = typeof paymentMethod === 'string' && paymentMethod.trim().toUpperCase() === 'VNPAY';
  const { canConfirm, canShip, canComplete, canCancel, requiresCancellationReason } = getOrderAllowedActions(
    order.status,
    paymentMethod,
  );

  const openActionDialog = (nextStatus) => {
    statusMutation.reset();
    setReason('');
    setFormError('');
    setActionType(nextStatus);
  };

  const handleSubmitStatus = (e) => {
    e.preventDefault();
    if (actionType === 'CANCELLED') {
      const trimmed = reason.trim();
      if (requiresCancellationReason && !trimmed) {
        setFormError('Đơn hàng VNPay yêu cầu nhập lý do hủy để hoàn tiền vào ví điểm.');
        return;
      }
      if ([...trimmed].length > 500 || trimmed.includes('\u0000')) {
        setFormError('Lý do hủy tối đa 500 ký tự và không chứa ký tự điều khiển.');
        return;
      }
      statusMutation.mutate({ status: 'CANCELLED', cancelReason: trimmed });
      return;
    }
    statusMutation.mutate({ status: actionType });
  };

  return (
    <>
      <PageHeading
        title={`Đơn hàng ${order.orderNumber || `#${order.id}`}`}
        description={`Đặt lúc ${formatDateTime(order.placedAt)}`}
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
          Về danh sách
        </Link>
      </PageHeading>

      <div className="admin-actions">
        <Badge tone={ORDER_STATUS_TONES[order.status] || 'neutral'}>
          {ORDER_STATUS_LABELS[order.status] || order.status}
        </Badge>
        {payment?.status && (
          <Badge tone={PAYMENT_STATUS_TONES[payment.status] || 'neutral'}>
            {PAYMENT_METHOD_LABELS[payment.method] || payment.method || 'Thanh toán'} ·{' '}
            {PAYMENT_STATUS_LABELS[payment.status] || payment.status}
          </Badge>
        )}
        {order.completedAt && (
          <Badge tone="success">Hoàn tất: {formatDateTime(order.completedAt)}</Badge>
        )}
        {order.cancelledAt && (
          <Badge tone="neutral">Đã hủy: {formatDateTime(order.cancelledAt)}</Badge>
        )}
      </div>

      <div className="admin-split">
        <div className="admin-form">
          <Panel title="Sản phẩm trong đơn">
            <AdminTable
              label="Danh sách sản phẩm trong đơn"
              columns={[
                { label: 'Sản phẩm / SKU' },
                { label: 'Số lượng' },
                { label: 'Đơn giá' },
                { label: 'Thành tiền' },
              ]}
            >
              {(order.items || []).map((item) => {
                const optionText = formatVariantOptions(item.variantOptionsSnapshot);
                return (
                  <tr key={item.id ?? `${item.productVariantId}-${item.variantSkuSnapshot}`}>
                    <td>
                      {item.productId ? (
                        <Link className="admin-text-link" to={`/admin/products/${item.productId}/edit`}>
                          {item.productNameSnapshot}
                        </Link>
                      ) : (
                        <strong>{item.productNameSnapshot}</strong>
                      )}
                      <small className="admin-block-muted">
                        {item.variantSkuSnapshot}
                        {optionText ? ` · ${optionText}` : ''}
                      </small>
                    </td>
                    <td>{item.quantity}</td>
                    <td>{money(item.unitPriceSnapshot?.amount)}</td>
                    <td><strong>{money(item.lineTotal?.amount)}</strong></td>
                  </tr>
                );
              })}
            </AdminTable>

            <dl className="admin-key-values">
              <div>
                <dt>Tạm tính hàng hóa</dt>
                <dd>{money(order.merchandiseTotal?.amount)}</dd>
              </div>
              <div>
                <dt>
                  Giảm giá voucher
                  {order.voucher?.code ? ` (${order.voucher.code})` : ''}
                </dt>
                <dd>
                  {Number(order.voucherDiscount?.amount || 0) > 0
                    ? `-${money(order.voucherDiscount?.amount)}`
                    : money(0)}
                </dd>
              </div>
              <div>
                <dt>Phí vận chuyển</dt>
                <dd>{money(order.shippingFee?.amount)}</dd>
              </div>
              <div>
                <dt>Tổng thanh toán</dt>
                <dd><strong>{money(order.payableTotal?.amount)}</strong></dd>
              </div>
              {Number(order.pointsUsedVnd || 0) > 0 && (
                <>
                  <div>
                    <dt>Điểm đã sử dụng</dt>
                    <dd>-{money(order.pointsUsedVnd)}</dd>
                  </div>
                  {order.cashPayableVnd != null && (
                    <div>
                      <dt>Thanh toán tiền mặt / cổng thanh toán</dt>
                      <dd><strong>{money(order.cashPayableVnd)}</strong></dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </Panel>

          <Panel title="Thông tin giao hàng & Ghi chú">
            <dl className="admin-key-values">
              <div>
                <dt>Người nhận</dt>
                <dd>{order.recipientNameSnapshot || '—'}</dd>
              </div>
              <div>
                <dt>Số điện thoại</dt>
                <dd>{order.recipientPhoneSnapshot || '—'}</dd>
              </div>
              <div>
                <dt>Địa chỉ giao hàng</dt>
                <dd>{order.deliveryAddressSnapshot || '—'}</dd>
              </div>
              <div>
                <dt>Ghi chú đơn hàng</dt>
                <dd>{order.note || 'Không có'}</dd>
              </div>
              {order.cancellationReason && (
                <div>
                  <dt>Lý do hủy</dt>
                  <dd>{order.cancellationReason}</dd>
                </div>
              )}
            </dl>
          </Panel>

          <Panel title="Lịch sử chuyển trạng thái">
            {transitions.length === 0 ? (
              <p className="admin-helper">Chưa có bản ghi chuyển trạng thái quản trị.</p>
            ) : (
              <ol className="admin-timeline">
                {transitions.map((entry, idx) => (
                  <li key={`${entry.transitionedAt}-${idx}`}>
                    <strong>
                      {ORDER_STATUS_LABELS[entry.previousStatus] || entry.previousStatus} →{' '}
                      {ORDER_STATUS_LABELS[entry.newStatus] || entry.newStatus}
                    </strong>
                    <small>
                      {formatDateTime(entry.transitionedAt)} · Quản trị viên #{entry.actorUserId}
                    </small>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="admin-form">
          <Panel title="Khách hàng">
            <p><strong>{customer?.displayName || '—'}</strong></p>
            <p className="admin-helper">ID khách hàng: #{customer?.id ?? '—'}</p>
            {customer?.id && (
              <Link className="admin-text-link" to={`/admin/customers/${customer.id}`}>
                Xem hồ sơ khách hàng
              </Link>
            )}
          </Panel>

          {payment && (
            <Panel title="Thông tin thanh toán">
              <dl className="admin-key-values">
                <div>
                  <dt>Phương thức</dt>
                  <dd><strong>{PAYMENT_METHOD_LABELS[payment.method] || payment.method || '—'}</strong></dd>
                </div>
                <div>
                  <dt>Trạng thái thanh toán</dt>
                  <dd>
                    <Badge tone={PAYMENT_STATUS_TONES[payment.status] || 'neutral'}>
                      {PAYMENT_STATUS_LABELS[payment.status] || payment.status}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt>Phần tiền mặt / cổng thanh toán</dt>
                  <dd>{money(payment.amountVnd)}</dd>
                </div>
                {Number(payment.pointsUsedVnd || 0) > 0 && (
                  <div>
                    <dt>Phần thanh toán bằng điểm</dt>
                    <dd>{money(payment.pointsUsedVnd)}</dd>
                  </div>
                )}
                {payment.paidAt && (
                  <div>
                    <dt>Thời điểm thanh toán</dt>
                    <dd>{formatDateTime(payment.paidAt)}</dd>
                  </div>
                )}
                {payment.refundedAt && (
                  <div>
                    <dt>Thời điểm hoàn tiền</dt>
                    <dd>{formatDateTime(payment.refundedAt)}</dd>
                  </div>
                )}
                {payment.paymentId != null && (
                  <div>
                    <dt>Phiên thanh toán</dt>
                    <dd>#{payment.paymentId}</dd>
                  </div>
                )}
                {payment.confirmedBy != null && (
                  <div>
                    <dt>Admin xác nhận thu COD</dt>
                    <dd>Quản trị viên #{payment.confirmedBy}</dd>
                  </div>
                )}
              </dl>
            </Panel>
          )}

          <Panel title="Xử lý đơn hàng">
            {canConfirm || canShip || canComplete || canCancel ? (
              <div className="admin-form">
                <p className="admin-helper">
                  {canComplete
                    ? paymentMethod === 'COD'
                      ? 'Xác nhận hoàn tất đơn COD đang giao sẽ đồng thời ghi nhận đã thu tiền mặt.'
                      : 'Đơn hàng đang giao có thể được xác nhận hoàn tất.'
                    : canShip
                      ? isVnpay
                        ? 'Đơn VNPay đã thanh toán có thể chuyển sang đang giao hoặc hủy trực tiếp (hoàn tiền vào ví điểm).'
                        : 'Đơn đã xác nhận có thể chuyển sang đang giao hoặc hủy nếu cần.'
                      : 'Đơn hàng chờ xác nhận có thể được xác nhận hoặc hủy nếu cần.'}
                </p>
                <div className="admin-actions">
                  {canConfirm && (
                    <Button size="compact" onClick={() => openActionDialog('CONFIRMED')}>
                      Xác nhận đơn hàng
                    </Button>
                  )}
                  {canShip && (
                    <Button size="compact" onClick={() => openActionDialog('SHIPPING')}>
                      Chuyển sang đang giao
                    </Button>
                  )}
                  {canComplete && (
                    <Button size="compact" onClick={() => openActionDialog('COMPLETED')}>
                      Hoàn tất đơn hàng
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      size="compact"
                      emphasis="outline"
                      intent="danger"
                      onClick={() => openActionDialog('CANCELLED')}
                    >
                      Hủy đơn hàng
                    </Button>
                  )}
                </div>
                {isVnpay && order.status === 'CONFIRMED' && (
                  <Link className="admin-link-button admin-link-button--outline" to="/admin/cancellation-requests">
                    Xem yêu cầu hủy VNPAY
                  </Link>
                )}
              </div>
            ) : (
              <p className="admin-helper">
                {['COMPLETED', 'CANCELLED', 'FAILED'].includes(order.status)
                  ? `Đơn hàng đang ở trạng thái kết thúc (${ORDER_STATUS_LABELS[order.status] || order.status}).`
                  : `Không có thao tác chuyển trạng thái khả dụng cho đơn hàng ở trạng thái ${ORDER_STATUS_LABELS[order.status] || order.status}.`}
              </p>
            )}
          </Panel>
        </div>
      </div>

      <Dialog
        open={Boolean(actionType)}
        title={
          actionType
            ? `${STATUS_ACTION_META[actionType]?.dialogVerb || 'Cập nhật'} đơn hàng ${order.orderNumber || `#${order.id}`}?`
            : ''
        }
        onClose={() => {
          if (!statusMutation.isPending) setActionType(null);
        }}
        dismissible={!statusMutation.isPending}
      >
        <form className="admin-form" onSubmit={handleSubmitStatus} noValidate>
          {actionType === 'CANCELLED' ? (
            <>
              {isVnpay && (
                <p className="admin-helper">
                  Hủy trực tiếp đơn <strong>VNPay</strong> sẽ hoàn toàn bộ tiền thanh toán và điểm đã dùng về ví điểm của khách hàng.
                </p>
              )}
              <FormField
                as="textarea"
                label={requiresCancellationReason ? 'Lý do hủy (bắt buộc với VNPay)' : 'Lý do hủy (tùy chọn)'}
                placeholder="Nhập lý do hủy đơn (tối đa 500 ký tự)…"
                required={requiresCancellationReason}
                maxLength={500}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFormError('');
                  if (statusMutation.error) statusMutation.reset();
                }}
                rows={3}
              />
            </>
          ) : actionType === 'COMPLETED' ? (
            <p>
              Xác nhận chuyển đơn hàng <strong>{order.orderNumber}</strong> sang trạng thái{' '}
              <strong>Hoàn tất</strong>?
              {paymentMethod === 'COD' && payment?.status === 'UNPAID'
                ? ' Hệ thống sẽ đồng thời đánh dấu thanh toán COD là Đã thanh toán và ghi nhận mã quản trị viên thu tiền.'
                : ''}
            </p>
          ) : (
            <p>{STATUS_ACTION_META[actionType]?.helper}</p>
          )}

          {formError && <Alert>{formError}</Alert>}
          {statusMutation.error && (
            <AdminErrorAlert
              error={statusMutation.error}
              onRetry={() => {
                statusMutation.reset();
                detailQuery.refetch();
              }}
              retryLabel="Tải lại đơn hàng"
            />
          )}

          <div className="admin-dialog-actions">
            <Button
              type="button"
              size="compact"
              emphasis="outline"
              disabled={statusMutation.isPending}
              onClick={() => setActionType(null)}
            >
              Giữ nguyên
            </Button>
            <Button
              type="submit"
              size="compact"
              intent={actionType === 'CANCELLED' ? 'danger' : 'brand'}
              loading={statusMutation.isPending}
            >
              {STATUS_ACTION_META[actionType]?.confirmLabel || 'Xác nhận'}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export default function LiveOrdersScreen() {
  const { orderId } = useParams();
  const { generation } = useAuth();
  const location = useLocation();
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 2_147_483_647,
  });

  const rawStatus = params.get('status') || '';
  const status = VALID_ORDER_STATUSES.has(rawStatus) ? rawStatus : '';
  const orderNumber = (params.get('orderNumber') || '').trim();
  const fromDate = params.get('from') || '';
  const toDate = params.get('to') || '';
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest';

  const orderSearch = useUrlSyncedInput(
    orderNumber,
    (nextOrderNumber) => update('orderNumber', nextOrderNumber),
    { navigationKey: `${location.key}|${location.search}` },
  );

  const handleClear = () => {
    orderSearch.reset();
    clear();
  };

  const invalidOrderNumber =
    Boolean(orderNumber) && (orderNumber.length > 128 || orderNumber.includes('\u0000'));
  const rawFromIso = dateInputToUtcStart(fromDate);
  const rawToIso = dateInputToUtcEndExclusive(toDate);
  const invalidDateInput = Boolean((fromDate && !rawFromIso) || (toDate && !rawToIso));
  const invalidDateRange = Boolean(
    !invalidDateInput && rawFromIso && rawToIso && rawFromIso >= rawToIso,
  );
  const fromIso = !invalidDateInput && !invalidDateRange ? rawFromIso : null;
  const toIso = !invalidDateInput && !invalidDateRange ? rawToIso : null;
  const hasPageError = invalidPage || invalidOffset;
  const hasValidationError = invalidDateRange || invalidDateInput || invalidOrderNumber || hasPageError;

  const listQuery = useQuery({
    queryKey: [
      'admin',
      'orders',
      'list',
      generation,
      { page: requestedPage - 1, size, status, orderNumber, fromIso, toIso, sort },
    ],
    queryFn: ({ signal }) =>
      listAdminOrders(
        {
          page: requestedPage - 1,
          size,
          status: status || undefined,
          orderNumber,
          from: fromIso || undefined,
          to: toIso || undefined,
          sort,
        },
        { signal },
      ),
    enabled: !orderId && !hasValidationError,
    retry: false,
  });

  if (orderId) {
    return <LiveOrderDetail key={orderId} orderId={orderId} />;
  }

  const data = listQuery.data;
  const rows = data?.items || [];
  const totalElements = data?.totalElements ?? 0;
  const returnTo = `${location.pathname}${location.search}`;
  const hasFilters = Boolean(status || orderNumber || orderSearch.value || fromDate || toDate || sort !== 'newest');
  const showPagination = !hasValidationError && !listQuery.error && (totalElements > 0 || requestedPage > 1);

  return (
    <>
      <PageHeading title="Quản lý đơn hàng">
        <Link className="admin-link-button admin-link-button--outline" to="/admin/cancellation-requests">
          Yêu cầu hủy VNPAY
        </Link>
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => listQuery.refetch()}
          disabled={listQuery.isFetching || hasValidationError}
        >
          {listQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
      </PageHeading>

      <div className="admin-tabs" aria-label="Lọc theo trạng thái đơn hàng">
        {[
          ['', 'Tất cả'],
          ['PENDING', 'Chờ xác nhận'],
          ['CONFIRMED', 'Đã xác nhận'],
          ['SHIPPING', 'Đang giao'],
          ['COMPLETED', 'Hoàn tất'],
          ['CANCELLED', 'Đã hủy'],
          ['FAILED', 'Thất bại'],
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
        title="Danh sách đơn hàng"
        actions={!hasValidationError ? <Badge tone="brand">{totalElements} đơn hàng</Badge> : null}
      >
        <div className="admin-toolbar">
          <input
            className="admin-search-input"
            aria-label="Tìm theo mã đơn hàng"
            placeholder="Nhập mã đơn hàng (khớp chính xác)…"
            maxLength={128}
            value={orderSearch.value}
            onChange={(e) => orderSearch.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                orderSearch.commitNow();
              }
            }}
          />
          <label>
            Từ ngày{' '}
            <input
              type="date"
              aria-label="Từ ngày"
              value={fromDate}
              onChange={(e) => update('from', e.target.value)}
            />
          </label>
          <label>
            Đến ngày{' '}
            <input
              type="date"
              aria-label="Đến ngày"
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

        {invalidOrderNumber && (
          <Alert>Mã đơn hàng tìm kiếm tối đa 128 ký tự và không chứa ký tự điều khiển.</Alert>
        )}
        {invalidDateRange && (
          <Alert>Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</Alert>
        )}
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
            <div className="admin-loading" role="status">Đang tải danh sách đơn hàng…</div>
          ) : rows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn đơn hàng' : 'Không có đơn hàng phù hợp'}
              description="Thử mã đơn khác hoặc xóa bộ lọc đang áp dụng."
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
              label="Danh sách đơn hàng"
              columns={[
                { label: 'Mã đơn' },
                { label: 'Khách hàng' },
                { label: 'Ngày đặt' },
                { label: 'Tổng thanh toán' },
                { label: 'Trạng thái' },
              ]}
            >
              {rows.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link
                      className="admin-text-link"
                      to={`/admin/orders/${order.id}`}
                      state={{ returnTo }}
                    >
                      {order.orderNumber || `#${order.id}`}
                    </Link>
                    <small className="admin-block-muted">ID #{order.id}</small>
                  </td>
                  <td>
                    {order.customer?.id ? (
                      <Link className="admin-text-link" to={`/admin/customers/${order.customer.id}`}>
                        {order.customer.displayName || `Khách hàng #${order.customer.id}`}
                      </Link>
                    ) : (
                      order.customer?.displayName || '—'
                    )}
                  </td>
                  <td>{formatDateTime(order.placedAt)}</td>
                  <td><strong>{money(order.payableTotal?.amount)}</strong></td>
                  <td>
                    <Badge tone={ORDER_STATUS_TONES[order.status] || 'neutral'}>
                      {ORDER_STATUS_LABELS[order.status] || order.status}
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
