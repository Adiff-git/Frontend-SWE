import { useState } from 'react';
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
import useAuth from '../../../hooks/useAuth';
import {
  ACCOUNT_STATUS_LABELS,
  ACCOUNT_STATUS_TONES,
  dateInputToUtcEndExclusive,
  dateInputToUtcStart,
  formatDateTime,
  hasIsoControlChar,
  isValidPositiveLongId,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const SEARCH_FIELDS = [
  ['displayName', 'Tên hiển thị', 100],
  ['email', 'Email', 254],
  ['username', 'Username', 50],
  ['phone', 'Số điện thoại', 20],
  ['id', 'ID khách hàng', 19],
];

const FIELD_MAX_LENGTH = Object.fromEntries(SEARCH_FIELDS.map(([key, , max]) => [key, max]));
const VALID_ACCOUNT_STATUSES = new Set(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'BANNED']);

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

      <Dialog
        open={Boolean(dialogMode)}
        title={dialogMode === 'SUSPENDED' ? 'Tạm khóa tài khoản khách hàng?' : 'Kích hoạt lại tài khoản?'}
        onClose={closeDialog}
        dismissible={!busy}
      >
        <form className="admin-form" onSubmit={handleSubmit} noValidate>
          <p>
            Khách hàng: <strong>{customer.displayName}</strong> (@{customer.username})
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
                }}
                required
              />
            </>
          )}

          {formError && <Alert>{formError}</Alert>}
          {activeError && <AdminErrorAlert error={activeError} />}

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
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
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
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  const fromIso = !invalidDateRange ? dateInputToUtcStart(fromDate) : null;
  const toIso = !invalidDateRange ? dateInputToUtcEndExclusive(toDate) : null;
  const invalidDateInput = Boolean((fromDate && !fromIso) || (toDate && !toIso));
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
        actions={<Badge tone="brand">{totalElements} tài khoản</Badge>}
      >
        <div className="admin-toolbar">
          <select
            aria-label="Trường tìm kiếm"
            value={field}
            onChange={(e) => {
              search.cancelPending();
              update('field', e.target.value);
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

        {listQuery.error && (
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
