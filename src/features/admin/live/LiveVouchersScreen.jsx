import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import { listAdminCategories, listAllAdminTaxonomy } from '../../../api/adminCatalog';
import {
  createAdminVoucher,
  getAdminVoucher,
  grantAdminVoucher,
  listAdminVouchers,
  setAdminVoucherStatus,
  updateAdminVoucher,
} from '../../../api/adminVouchers';
import useAuth from '../../../hooks/useAuth';
import {
  buildVoucherPatchPayload,
  canGrantVoucher,
  canToggleVoucherStatus,
  formatDateTime,
  isoToLocalDatetimeInput,
  isValidPositiveLongId,
  isValidWholeVndAmount,
  localDatetimeInputToIso,
  money,
  VOUCHER_DISCOUNT_TYPE_LABELS,
  VOUCHER_STATUS_LABELS,
  VOUCHER_STATUS_TONES,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, Icon, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { isLiveVoucherCodeClaimEnabled } from './liveCapabilities';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const VALID_VOUCHER_STATUSES = new Set(['ACTIVE', 'SCHEDULED', 'DISABLED', 'EXHAUSTED', 'EXPIRED']);
const VALID_VOUCHER_TYPES = new Set(['PERCENTAGE', 'FIXED_AMOUNT']);
const VALID_VOUCHER_SORTS = new Set(['NEWEST', 'OLDEST', 'CODE_ASC', 'CODE_DESC']);

function formatDiscountSummary(def) {
  if (!def) return '—';
  if (def.discountType === 'PERCENTAGE') {
    const capText = def.maximumDiscount != null ? ` · Tối đa ${money(def.maximumDiscount)}` : '';
    return `${def.discountValue}%${capText}`;
  }
  return money(def.discountValue);
}

function toInitialForm(voucher, supportsClaimableByCode) {
  const def = voucher?.definition;
  if (!def) {
    return {
      code: '',
      title: '',
      description: '',
      discountType: 'PERCENTAGE',
      discountValue: '10',
      minimumSubtotal: '0',
      maximumDiscount: '',
      validFrom: '',
      validUntil: '',
      globalUsageLimit: '',
      perCustomerUsageLimit: '',
      categoryId: '',
      enabled: true,
      ...(supportsClaimableByCode ? { claimableByCode: false } : {}),
    };
  }
  return {
    code: def.code || '',
    title: def.title || '',
    description: def.description || '',
    discountType: def.discountType || 'PERCENTAGE',
    discountValue: def.discountValue != null ? String(def.discountValue) : '',
    minimumSubtotal: def.minimumSubtotal != null ? String(def.minimumSubtotal) : '0',
    maximumDiscount: def.maximumDiscount != null ? String(def.maximumDiscount) : '',
    validFrom: isoToLocalDatetimeInput(def.validFrom),
    validUntil: isoToLocalDatetimeInput(def.validUntil),
    globalUsageLimit: def.globalUsageLimit != null ? String(def.globalUsageLimit) : '',
    perCustomerUsageLimit: def.perCustomerUsageLimit != null ? String(def.perCustomerUsageLimit) : '',
    categoryId: def.categoryId || '',
    enabled: Boolean(def.enabled),
    ...(supportsClaimableByCode ? { claimableByCode: Boolean(def.claimableByCode) } : {}),
  };
}

function validateVoucherForm(form, { isFrozen, isEdit, baseline, supportsClaimableByCode }) {
  const title = form.title.trim();
  const description = form.description.trim();

  if (!title || title.length > 200) {
    return { error: 'Tiêu đề voucher bắt buộc và tối đa 200 ký tự.' };
  }
  if (description.length > 2000) {
    return { error: 'Mô tả tối đa 2000 ký tự.' };
  }

  if (isFrozen) {
    return {
      error: '',
      createPayload: null,
    };
  }

  const code = form.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{1,64}$/.test(code)) {
    return { error: 'Mã voucher gồm 1–64 ký tự chữ hoa A-Z, số 0-9, _ hoặc -.' };
  }

  const discountRaw = form.discountValue.trim();
  const discountNum = Number(discountRaw);
  if (!discountRaw) {
    return { error: 'Mức giảm phải lớn hơn 0.' };
  }

  if (form.discountType === 'PERCENTAGE') {
    if (!Number.isFinite(discountNum) || discountNum <= 0 || discountNum > 100 || !/^\d+(\.\d{1,2})?$/.test(discountRaw)) {
      return { error: 'Giảm phần trăm phải trong khoảng (0, 100] và tối đa 2 chữ số thập phân.' };
    }
  } else if (!isValidWholeVndAmount(discountRaw, { allowZero: false })) {
    return { error: 'Giảm cố định phải là số nguyên VND dương hợp lệ (tối đa 30 chữ số).' };
  }

  const minRaw = form.minimumSubtotal.trim();
  const minEffective = minRaw === '' ? '0' : minRaw;
  if (!isValidWholeVndAmount(minEffective, { allowZero: true })) {
    return { error: 'Đơn tối thiểu phải là số nguyên VND không âm hợp lệ (tối đa 30 chữ số).' };
  }

  let maxVal = null;
  if (form.discountType === 'PERCENTAGE' && form.maximumDiscount.trim() !== '') {
    const maxRaw = form.maximumDiscount.trim();
    if (!isValidWholeVndAmount(maxRaw, { allowZero: true })) {
      return { error: 'Giảm tối đa phải là số nguyên VND không âm hợp lệ (tối đa 30 chữ số).' };
    }
    maxVal = BigInt(maxRaw) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(maxRaw) : maxRaw;
  }

  let globalLimit = null;
  if (form.globalUsageLimit.trim() !== '') {
    const gRaw = form.globalUsageLimit.trim();
    if (!isValidPositiveLongId(gRaw)) {
      return { error: 'Giới hạn lượt dùng toàn hệ thống phải là số nguyên dương hợp lệ.' };
    }
    globalLimit = BigInt(gRaw) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(gRaw) : gRaw;
  }

  let perCustomerLimit = null;
  if (form.perCustomerUsageLimit.trim() !== '') {
    const pRaw = form.perCustomerUsageLimit.trim();
    if (!isValidPositiveLongId(pRaw)) {
      return { error: 'Giới hạn mỗi khách phải là số nguyên dương hợp lệ.' };
    }
    perCustomerLimit = BigInt(pRaw) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(pRaw) : pRaw;
  }

  const validFrom = localDatetimeInputToIso(form.validFrom);
  const validUntil = localDatetimeInputToIso(form.validUntil);
  if (form.validFrom && !validFrom) {
    return { error: 'Thời gian bắt đầu không hợp lệ.' };
  }
  if (form.validUntil && !validUntil) {
    return { error: 'Thời gian kết thúc không hợp lệ.' };
  }

  const datesChanged =
    !isEdit ||
    form.validFrom.trim() !== String(baseline?.validFrom ?? '').trim() ||
    form.validUntil.trim() !== String(baseline?.validUntil ?? '').trim();

  if (datesChanged && validFrom && validUntil && Date.parse(validFrom) >= Date.parse(validUntil)) {
    return { error: 'Thời gian kết thúc phải sau thời gian bắt đầu.' };
  }

  const exactDiscount =
    form.discountType === 'PERCENTAGE'
      ? discountNum
      : BigInt(discountRaw) <= BigInt(Number.MAX_SAFE_INTEGER)
        ? Number(discountRaw)
        : discountRaw;
  const exactMin =
    BigInt(minEffective) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(minEffective) : minEffective;

  return {
    error: '',
    createPayload: {
      code,
      title,
      description: description || null,
      discountType: form.discountType,
      discountValue: exactDiscount,
      minimumSubtotal: exactMin,
      maximumDiscount: form.discountType === 'PERCENTAGE' ? maxVal : null,
      validFrom,
      validUntil,
      globalUsageLimit: globalLimit,
      perCustomerUsageLimit: perCustomerLimit,
      categoryId: form.categoryId?.trim() || null,
      enabled: Boolean(form.enabled),
      ...(supportsClaimableByCode ? { claimableByCode: Boolean(form.claimableByCode) } : {}),
    },
  };
}

function VoucherGrantDialog({ voucher, onClose }) {
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState('');
  const [formError, setFormError] = useState('');

  const grantMutation = useMutation({
    mutationFn: (idText) => grantAdminVoucher(voucher.id, idText),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'vouchers'] });
      notify(`Đã cấp voucher ${voucher.definition?.code} (Mã ví #${res?.walletEntitlementId}).`);
      onClose();
    },
  });

  if (!voucher) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = customerId.trim();
    if (!isValidPositiveLongId(trimmed)) {
      setFormError('Nhập ID khách hàng là số nguyên dương hợp lệ (tối đa 9223372036854775807).');
      return;
    }
    grantMutation.mutate(trimmed);
  };

  return (
    <Dialog
      open
      title={`Cấp voucher ${voucher.definition?.code || ''}`}
      onClose={() => {
        if (!grantMutation.isPending) onClose();
      }}
      dismissible={!grantMutation.isPending}
    >
      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        <p className="admin-helper">
          Cấp trực tiếp voucher <strong>{voucher.definition?.title}</strong> vào ví của một khách hàng đang hoạt động.{' '}
          <Link className="admin-text-link" to="/admin/customers">Tra cứu ID khách hàng</Link>
        </p>

        <FormField
          label="ID khách hàng *"
          type="text"
          inputMode="numeric"
          placeholder="Vd: 42"
          value={customerId}
          disabled={grantMutation.isPending}
          onChange={(e) => {
            setCustomerId(e.target.value);
            setFormError('');
            if (grantMutation.error) grantMutation.reset();
          }}
          required
        />

        {formError && <Alert>{formError}</Alert>}
        {grantMutation.error && <AdminErrorAlert error={grantMutation.error} />}

        <div className="admin-dialog-actions">
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={grantMutation.isPending}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button type="submit" size="compact" loading={grantMutation.isPending}>
            Cấp voucher
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function VoucherEditorForm({
  voucher,
  backTo,
  categories = [],
  categoriesError = null,
  onReload = null,
  isReloading = false,
}) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const isEdit = Boolean(voucher);
  const isFrozen = Boolean(voucher && (voucher.grantCount > 0 || voucher.redeemedCount > 0));
  const supportsClaimableByCode = isEdit
    ? typeof voucher?.definition?.claimableByCode === 'boolean'
    : isLiveVoucherCodeClaimEnabled();

  const [baseline, setBaseline] = useState(() => toInitialForm(voucher, supportsClaimableByCode));
  const [form, setForm] = useState(() => toInitialForm(voucher, supportsClaimableByCode));
  const [prevFrozen, setPrevFrozen] = useState(isFrozen);
  const [validationError, setValidationError] = useState('');
  const [grantOpen, setGrantOpen] = useState(false);

  if (isEdit && isFrozen && !prevFrozen) {
    setPrevFrozen(true);
    const serverInitial = toInitialForm(voucher, supportsClaimableByCode);
    setBaseline(serverInitial);
    setForm((prev) => ({
      ...serverInitial,
      title: prev.title,
      description: prev.description,
      ...(supportsClaimableByCode ? { claimableByCode: prev.claimableByCode } : {}),
    }));
  }

  const saveMutation = useMutation({
    mutationFn: (payload) =>
      isEdit ? updateAdminVoucher(voucher.id, payload) : createAdminVoucher(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'vouchers'] });
      if (isEdit) {
        queryClient.setQueryData(['admin', 'vouchers', 'detail', String(voucher.id), generation], saved);
        const nextSupportsClaimable = typeof saved?.definition?.claimableByCode === 'boolean';
        const nextInitial = toInitialForm(saved, nextSupportsClaimable);
        setBaseline(nextInitial);
        setForm(nextInitial);
        notify(`Đã cập nhật voucher ${saved.definition?.code}.`);
      } else {
        notify(`Đã tạo voucher ${saved.definition?.code}.`);
        navigate(`/admin/promotions/${saved.id}/edit`, { replace: true, state: { returnTo: backTo } });
      }
    },
  });

  const statusMutation = useMutation({
    mutationFn: (nextEnabled) => setAdminVoucherStatus(voucher.id, nextEnabled),
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin', 'vouchers', 'detail', String(voucher.id), generation], updated);
      queryClient.invalidateQueries({ queryKey: ['admin', 'vouchers', 'list'] });
      setBaseline((prev) => ({ ...prev, enabled: Boolean(updated.definition?.enabled) }));
      setForm((prev) => ({ ...prev, enabled: Boolean(updated.definition?.enabled) }));
      notify(updated.definition?.enabled ? 'Đã kích hoạt voucher.' : 'Đã tạm tắt voucher.');
    },
  });

  const isMutating = saveMutation.isPending || statusMutation.isPending;

  const handleReload = async () => {
    if (!onReload || isMutating || isReloading) return;
    const result = await onReload();
    if (result?.error || !result?.data) return;
    const latest = result.data;
    const nextSupportsClaimable = typeof latest?.definition?.claimableByCode === 'boolean';
    const nextInitial = toInitialForm(latest, nextSupportsClaimable);
    setBaseline(nextInitial);
    setForm(nextInitial);
    setPrevFrozen(Boolean(latest.grantCount > 0 || latest.redeemedCount > 0));
    setValidationError('');
    saveMutation.reset();
    statusMutation.reset();
  };

  const updateField = (key, value) => {
    if (isMutating) return;
    setForm((prev) => ({ ...prev, [key]: value }));
    setValidationError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isMutating) return;
    const result = validateVoucherForm(form, {
      isFrozen,
      isEdit,
      baseline,
      supportsClaimableByCode,
    });
    if (result.error) {
      setValidationError(result.error);
      return;
    }

    if (!isEdit) {
      saveMutation.mutate(result.createPayload);
      return;
    }

    const patch = buildVoucherPatchPayload(baseline, form, isFrozen);
    if (!patch) {
      setValidationError('Chưa có thay đổi nào để lưu.');
      return;
    }
    saveMutation.mutate(patch);
  };

  const exampleAmount = 6000000;
  const rawDiscountVal = Number(form.discountValue);
  const discountVal = Number.isFinite(rawDiscountVal) && rawDiscountVal > 0 ? rawDiscountVal : 0;
  const maxCap = form.maximumDiscount !== '' ? Number(form.maximumDiscount) : Infinity;
  const estimatedDiscount = Number(form.minimumSubtotal) > exampleAmount ? 0 :
    form.discountType === 'PERCENTAGE'
      ? Math.min(
          (exampleAmount * Math.min(discountVal, 100)) / 100,
          Number.isFinite(maxCap) && maxCap >= 0 ? maxCap : Infinity,
        )
      : Math.min(exampleAmount, discountVal);

  const canGrant = canGrantVoucher(voucher);
  const canToggle = canToggleVoucherStatus(voucher);
  const isDirty = isEdit ? Boolean(buildVoucherPatchPayload(baseline, form, isFrozen)) : true;

  return (
    <>
      <PageHeading
        title={isEdit ? `Chỉnh sửa voucher ${voucher.definition?.code}` : 'Tạo voucher mới'}
        description={
          isEdit
            ? `ID #${voucher.id} · ${VOUCHER_STATUS_LABELS[voucher.status] || voucher.status}`
            : 'Khởi tạo mã giảm giá áp dụng cho đơn hàng.'
        }
      >
        {isEdit && onReload && (
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={isMutating || isReloading}
            onClick={handleReload}
          >
            {isReloading ? 'Đang làm mới…' : 'Làm mới'}
          </Button>
        )}
        <Link className="admin-link-button admin-link-button--outline" to={backTo}>
          Về danh sách
        </Link>
      </PageHeading>

      {isFrozen && (
        <div className="admin-alert" role="status">
          <strong>Voucher đã được cấp ({voucher.grantCount}) hoặc đã sử dụng ({voucher.redeemedCount}).</strong>
          <p style={{ margin: '4px 0 0' }}>
            {supportsClaimableByCode
              ? 'Theo quy tắc backend, hiện chỉ có thể chỉnh sửa tiêu đề, mô tả và quyền nhập mã; các trường điều kiện ưu đãi đã được khóa.'
              : 'Theo quy tắc backend, hiện chỉ có thể chỉnh sửa tiêu đề và mô tả; các trường điều kiện ưu đãi đã được khóa.'}
          </p>
        </div>
      )}

      <form className="admin-editor" onSubmit={handleSubmit} noValidate>
        <div className="admin-editor-main">
          {validationError && <Alert>{validationError}</Alert>}
          {saveMutation.error && (
            <AdminErrorAlert
              error={saveMutation.error}
              onReload={isEdit && onReload ? handleReload : undefined}
              onRetry={isEdit && onReload ? handleReload : undefined}
              retryLabel="Tải lại dữ liệu mới nhất"
            />
          )}
          {statusMutation.error && (
            <AdminErrorAlert
              error={statusMutation.error}
              onReload={isEdit && onReload ? handleReload : undefined}
              onRetry={isEdit && onReload ? handleReload : undefined}
              retryLabel="Tải lại dữ liệu mới nhất"
            />
          )}

          <Panel title="Thông tin cơ bản">
            <div className="admin-field-grid">
              <FormField
                label="Mã voucher *"
                placeholder="VD: WELCOME10"
                hint="1–64 ký tự chữ hoa A-Z, số 0-9, _ hoặc -."
                maxLength={64}
                value={form.code}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('code', e.target.value.toUpperCase())}
                required
              />
              <FormField
                label="Tiêu đề chương trình *"
                placeholder="VD: Ưu đãi chào mừng"
                maxLength={200}
                value={form.title}
                disabled={isMutating}
                onChange={(e) => updateField('title', e.target.value)}
                required
              />
            </div>
            <FormField
              as="textarea"
              label="Mô tả"
              placeholder="Mô tả điều kiện hoặc ghi chú hiển thị cho khách hàng…"
              maxLength={2000}
              value={form.description}
              disabled={isMutating}
              onChange={(e) => updateField('description', e.target.value)}
              rows={3}
            />
            {supportsClaimableByCode && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.claimableByCode)}
                  disabled={isMutating}
                  onChange={(e) => updateField('claimableByCode', e.target.checked)}
                />
                <span>Cho phép khách hàng tự nhập mã để lưu vào ví</span>
              </label>
            )}
          </Panel>

          <Panel title="Mức giảm & Điều kiện áp dụng">
            <div className="admin-field-grid">
              <FormField
                as="select"
                label="Loại giảm giá"
                value={form.discountType}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('discountType', e.target.value)}
              >
                <option value="PERCENTAGE">{VOUCHER_DISCOUNT_TYPE_LABELS.PERCENTAGE}</option>
                <option value="FIXED_AMOUNT">{VOUCHER_DISCOUNT_TYPE_LABELS.FIXED_AMOUNT}</option>
              </FormField>

              <FormField
                label={form.discountType === 'PERCENTAGE' ? 'Mức giảm (%) *' : 'Mức giảm (VND) *'}
                type={form.discountType === 'PERCENTAGE' ? 'number' : 'text'}
                inputMode={form.discountType === 'PERCENTAGE' ? 'decimal' : 'numeric'}
                step={form.discountType === 'PERCENTAGE' ? '0.01' : undefined}
                min={form.discountType === 'PERCENTAGE' ? '0.01' : undefined}
                value={form.discountValue}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('discountValue', e.target.value)}
                required
              />

              {form.discountType === 'PERCENTAGE' && (
                <FormField
                  label="Giảm tối đa (VND)"
                  type="text"
                  inputMode="numeric"
                  placeholder="Để trống nếu không giới hạn"
                  value={form.maximumDiscount}
                  disabled={isFrozen || isMutating}
                  onChange={(e) => updateField('maximumDiscount', e.target.value)}
                />
              )}

              <FormField
                label="Đơn hàng tối thiểu (VND) *"
                type="text"
                inputMode="numeric"
                value={form.minimumSubtotal}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('minimumSubtotal', e.target.value)}
                required
              />

              <FormField
                label="Tổng lượt dùng toàn hệ thống"
                type="text"
                inputMode="numeric"
                placeholder="Để trống = không giới hạn"
                value={form.globalUsageLimit}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('globalUsageLimit', e.target.value)}
              />

              <FormField
                label="Giới hạn mỗi khách hàng"
                type="text"
                inputMode="numeric"
                placeholder="Để trống = không giới hạn"
                value={form.perCustomerUsageLimit}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('perCustomerUsageLimit', e.target.value)}
              />

              <FormField
                as="select"
                label="Danh mục áp dụng"
                hint="Để trống sẽ áp dụng cho mọi sản phẩm; nếu chọn danh mục sẽ áp dụng cho danh mục đó và các danh mục con."
                value={form.categoryId}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('categoryId', e.target.value)}
              >
                <option value="">Tất cả sản phẩm</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
                {form.categoryId && !categories.some((cat) => cat.id === form.categoryId) && (
                  <option value={form.categoryId}>Danh mục ({form.categoryId})</option>
                )}
              </FormField>
            </div>
            {categoriesError && <AdminErrorAlert error={categoriesError} />}
          </Panel>

          <Panel title="Thời gian hiệu lực" description="Để trống nếu áp dụng vô thời hạn.">
            <div className="admin-field-grid">
              <FormField
                label="Bắt đầu từ"
                type="datetime-local"
                step="1"
                value={form.validFrom}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('validFrom', e.target.value)}
              />
              <FormField
                label="Kết thúc lúc"
                type="datetime-local"
                step="1"
                value={form.validUntil}
                disabled={isFrozen || isMutating}
                onChange={(e) => updateField('validUntil', e.target.value)}
              />
            </div>

            {!isEdit && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <input
                  type="checkbox"
                  checked={form.enabled}
                  disabled={isMutating}
                  onChange={(e) => updateField('enabled', e.target.checked)}
                />
                <span>Kích hoạt voucher ngay sau khi tạo</span>
              </label>
            )}
          </Panel>
        </div>

        <Panel title="Tóm tắt & Thao tác">
          <div className="admin-form">
            <div className="admin-actions">
              <Badge tone="brand">{form.code || 'MÃ VOUCHER'}</Badge>
              {isEdit && (
                <Badge tone={VOUCHER_STATUS_TONES[voucher.status] || 'neutral'}>
                  {VOUCHER_STATUS_LABELS[voucher.status] || voucher.status}
                </Badge>
              )}
            </div>

            <dl className="admin-key-values">
              <div>
                <dt>Đơn tham khảo</dt>
                <dd>{money(exampleAmount)}</dd>
              </div>
              <div>
                <dt>Giảm ước tính</dt>
                <dd><strong>{money(Number.isFinite(estimatedDiscount) ? estimatedDiscount : 0)}</strong></dd>
              </div>
              {isEdit && (
                <>
                  <div>
                    <dt>Đã sử dụng</dt>
                    <dd>{voucher.redeemedCount}</dd>
                  </div>
                  <div>
                    <dt>Lượt còn lại</dt>
                    <dd>{voucher.remainingGlobalUsage ?? 'Không giới hạn'}</dd>
                  </div>
                  <div>
                    <dt>Đã cấp vào ví</dt>
                    <dd>{voucher.grantCount}</dd>
                  </div>
                </>
              )}
            </dl>

            {isEdit && (
              <div className="admin-form">
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={!canToggle || isMutating}
                  loading={statusMutation.isPending}
                  title={!canToggle ? 'Không thể kích hoạt lại voucher đã hết hạn hoặc hết lượt.' : undefined}
                  onClick={() => statusMutation.mutate(!voucher.definition?.enabled)}
                >
                  {voucher.definition?.enabled ? 'Tạm tắt voucher' : 'Kích hoạt voucher'}
                </Button>
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={!canGrant || isMutating}
                  title={!canGrant ? 'Chỉ cấp trực tiếp được khi voucher đang ở trạng thái Hoạt động (ACTIVE).' : undefined}
                  onClick={() => setGrantOpen(true)}
                >
                  Cấp trực tiếp cho khách hàng
                </Button>
              </div>
            )}
          </div>
        </Panel>

        <div className="admin-save-bar">
          <span>
            {isEdit && !isDirty
              ? 'Chưa có thay đổi'
              : isFrozen
                ? supportsClaimableByCode
                  ? 'Chỉ cập nhật tiêu đề, mô tả và quyền nhập mã'
                  : 'Chỉ cập nhật tiêu đề và mô tả'
                : 'Sẵn sàng lưu thay đổi'}
          </span>
          <div className="admin-actions">
            <Link className="admin-link-button admin-link-button--outline" to={backTo}>
              Hủy
            </Link>
            <Button type="submit" size="compact" disabled={isMutating} loading={saveMutation.isPending}>
              {isEdit ? 'Lưu thay đổi' : 'Tạo voucher'}
            </Button>
          </div>
        </div>
      </form>

      {grantOpen && canGrant && (
        <VoucherGrantDialog voucher={voucher} onClose={() => setGrantOpen(false)} />
      )}
    </>
  );
}

export default function LiveVouchersScreen({ create = false }) {
  const { voucherId } = useParams();
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const location = useLocation();
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 2_147_483_647,
  });

  const [grantTarget, setGrantTarget] = useState(null);

  const isEditor = create || Boolean(voucherId);
  const backTo = location.state?.returnTo?.startsWith('/admin/promotions')
    ? location.state.returnTo
    : '/admin/promotions';

  const q = (params.get('q') || '').trim();
  const rawType = params.get('type') || '';
  const type = VALID_VOUCHER_TYPES.has(rawType) ? rawType : '';
  const rawStatus = params.get('status') || '';
  const status = VALID_VOUCHER_STATUSES.has(rawStatus) ? rawStatus : '';
  const rawSort = params.get('sort') || 'NEWEST';
  const sort = VALID_VOUCHER_SORTS.has(rawSort) ? rawSort : 'NEWEST';

  const invalidQuery = Boolean(q) && q.length > 200;
  const hasPageError = invalidPage || invalidOffset;

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'all', generation],
    queryFn: ({ signal }) => listAllAdminTaxonomy(listAdminCategories, { sort: 'name,asc', signal }),
    staleTime: 60 * 1000,
    retry: false,
  });

  const categories = categoriesQuery.data?.items || [];
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const detailQuery = useQuery({
    queryKey: ['admin', 'vouchers', 'detail', voucherId, generation],
    queryFn: ({ signal }) => getAdminVoucher(voucherId, { signal }),
    enabled: Boolean(voucherId),
    retry: false,
  });

  const listQuery = useQuery({
    queryKey: [
      'admin',
      'vouchers',
      'list',
      generation,
      { page: requestedPage - 1, size, q, type, status, sort },
    ],
    queryFn: ({ signal }) =>
      listAdminVouchers(
        {
          page: requestedPage - 1,
          size,
          q,
          type: type || undefined,
          status: status || undefined,
          sort,
        },
        { signal },
      ),
    enabled: !isEditor && !invalidQuery && !hasPageError,
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }) => setAdminVoucherStatus(id, enabled),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'vouchers'] });
      notify(
        updated.definition?.enabled
          ? `Đã bật voucher ${updated.definition?.code}.`
          : `Đã tắt voucher ${updated.definition?.code}.`,
      );
    },
  });

  const search = useUrlSyncedInput(
    q,
    (nextQ) => {
      toggleMutation.reset();
      update('q', nextQ);
    },
    { navigationKey: `${location.key}|${location.search}` },
  );

  const handleFilterUpdate = (key, value) => {
    toggleMutation.reset();
    update(key, value);
  };

  const handleClear = () => {
    toggleMutation.reset();
    search.reset();
    clear();
  };

  if (create) {
    return (
      <VoucherEditorForm
        key="create"
        voucher={null}
        backTo={backTo}
        categories={categories}
        categoriesError={categoriesQuery.error}
      />
    );
  }

  if (voucherId) {
    if (detailQuery.isPending) {
      return <div className="admin-loading" role="status">Đang tải thông tin voucher…</div>;
    }
    if (detailQuery.error) {
      return (
        <>
          <PageHeading title={`Voucher #${voucherId}`}>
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
    const voucher = detailQuery.data;
    if (!voucher) {
      return (
        <Empty title="Không tìm thấy voucher">
          <Link className="admin-text-link" to={backTo}>Về danh sách khuyến mãi</Link>
        </Empty>
      );
    }
    return (
      <VoucherEditorForm
        key={voucher.id}
        voucher={voucher}
        backTo={backTo}
        categories={categories}
        categoriesError={categoriesQuery.error}
        onReload={() => detailQuery.refetch()}
        isReloading={detailQuery.isFetching}
      />
    );
  }

  const data = listQuery.data;
  const rows = data?.items || [];
  const totalElements = data?.totalElements ?? 0;
  const returnTo = `${location.pathname}${location.search}`;
  const hasFilters = Boolean(q || search.value || type || status || sort !== 'NEWEST');
  const showPagination =
    !invalidQuery && !hasPageError && !listQuery.error && (totalElements > 0 || requestedPage > 1);

  return (
    <>
      <PageHeading title="Quản lý khuyến mãi & Voucher">
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => {
            toggleMutation.reset();
            listQuery.refetch();
          }}
          disabled={listQuery.isFetching || invalidQuery || hasPageError}
        >
          {listQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
        <Link className="admin-link-button" to="/admin/promotions/new" state={{ returnTo }}>
          <Icon name="plus" />
          Tạo voucher
        </Link>
      </PageHeading>

      <div className="admin-tabs" aria-label="Lọc trạng thái voucher">
        {[
          ['', 'Tất cả'],
          ['ACTIVE', 'Đang hoạt động'],
          ['SCHEDULED', 'Lên lịch'],
          ['DISABLED', 'Tạm tắt'],
          ['EXHAUSTED', 'Hết lượt'],
          ['EXPIRED', 'Hết hạn'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => handleFilterUpdate('status', key)}
          >
            {label}
          </button>
        ))}
      </div>

      <Panel
        title="Danh sách voucher"
        actions={<Badge tone="brand">{totalElements} voucher</Badge>}
      >
        <div className="admin-toolbar">
          <input
            className="admin-search-input"
            aria-label="Tìm voucher"
            placeholder="Tìm theo mã hoặc tiêu đề voucher…"
            maxLength={200}
            value={search.value}
            onChange={(e) => {
              toggleMutation.reset();
              search.onChange(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                search.commitNow();
              }
            }}
          />
          <select
            aria-label="Loại giảm giá"
            value={type}
            onChange={(e) => handleFilterUpdate('type', e.target.value)}
          >
            <option value="">Tất cả loại</option>
            <option value="PERCENTAGE">Theo phần trăm</option>
            <option value="FIXED_AMOUNT">Số tiền cố định</option>
          </select>
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => handleFilterUpdate('sort', e.target.value)}
          >
            <option value="NEWEST">Mới nhất</option>
            <option value="OLDEST">Cũ nhất</option>
            <option value="CODE_ASC">Mã A → Z</option>
            <option value="CODE_DESC">Mã Z → A</option>
          </select>
          {hasFilters && (
            <Button size="compact" emphasis="outline" onClick={handleClear}>
              Xóa bộ lọc
            </Button>
          )}
        </div>

        {invalidQuery && <Alert>Từ khóa tìm kiếm tối đa 200 ký tự.</Alert>}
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
        {toggleMutation.error && <AdminErrorAlert error={toggleMutation.error} />}

        {!invalidQuery && !hasPageError && !listQuery.error && (
          listQuery.isPending ? (
            <div className="admin-loading" role="status">Đang tải danh sách voucher…</div>
          ) : rows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn voucher' : 'Chưa có voucher phù hợp'}
              description="Thử từ khóa khác, xóa bộ lọc hoặc tạo voucher mới."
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
              label="Danh sách voucher"
              columns={[
                { label: 'Chương trình' },
                { label: 'Ưu đãi' },
                { label: 'Hiệu lực' },
                { label: 'Sử dụng / Đã cấp' },
                { label: 'Trạng thái' },
                { label: 'Thao tác' },
              ]}
            >
              {rows.map((voucher) => {
                const def = voucher.definition;
                const canGrant = canGrantVoucher(voucher);
                const canToggle = canToggleVoucherStatus(voucher);
                return (
                  <tr key={voucher.id}>
                    <td>
                      <Link
                        className="admin-text-link"
                        to={`/admin/promotions/${voucher.id}/edit`}
                        state={{ returnTo }}
                      >
                        {def?.title || def?.code}
                      </Link>
                      <small className="admin-block-muted">
                        {def?.code}
                        {typeof def?.claimableByCode === 'boolean'
                          ? ` · ${def.claimableByCode ? 'Nhập mã' : 'Cấp trực tiếp'}`
                          : ''}
                        {def?.categoryId
                          ? ` · Danh mục: ${categoryNameById.get(def.categoryId) || def.categoryId}`
                          : ''}
                      </small>
                    </td>
                    <td>
                      <strong>{formatDiscountSummary(def)}</strong>
                      <small className="admin-block-muted">
                        Đơn tối thiểu {money(def?.minimumSubtotal)}
                      </small>
                    </td>
                    <td>
                      {def?.validFrom || def?.validUntil ? (
                        <>
                          <span>{def.validFrom ? formatDateTime(def.validFrom) : 'Ngay lập tức'}</span>
                          <small className="admin-block-muted">
                            đến {def.validUntil ? formatDateTime(def.validUntil) : 'Không giới hạn'}
                          </small>
                        </>
                      ) : (
                        'Không giới hạn'
                      )}
                    </td>
                    <td>
                      {voucher.redeemedCount} / {def?.globalUsageLimit ?? '∞'} dùng
                      <small className="admin-block-muted">{voucher.grantCount} đã cấp</small>
                    </td>
                    <td>
                      <Badge tone={VOUCHER_STATUS_TONES[voucher.status] || 'neutral'}>
                        {VOUCHER_STATUS_LABELS[voucher.status] || voucher.status}
                      </Badge>
                    </td>
                    <td>
                      <div className="admin-row-actions">
                        <Link
                          to={`/admin/promotions/${voucher.id}/edit`}
                          state={{ returnTo }}
                          aria-label={`Sửa ${def?.code}`}
                        >
                          <Icon name="edit" />
                        </Link>
                        <button
                          type="button"
                          disabled={!canToggle || toggleMutation.isPending}
                          title={!canToggle ? 'Không thể bật lại voucher đã hết hạn hoặc hết lượt.' : undefined}
                          onClick={() =>
                            toggleMutation.mutate({
                              id: voucher.id,
                              enabled: !def?.enabled,
                            })
                          }
                        >
                          {def?.enabled ? 'Tắt' : 'Bật'}
                        </button>
                        <button
                          type="button"
                          disabled={!canGrant}
                          title={!canGrant ? 'Chỉ cấp được khi voucher đang hoạt động (ACTIVE).' : undefined}
                          onClick={() => setGrantTarget(voucher)}
                        >
                          Cấp
                        </button>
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

      {grantTarget && canGrantVoucher(grantTarget) && (
        <VoucherGrantDialog voucher={grantTarget} onClose={() => setGrantTarget(null)} />
      )}
    </>
  );
}
