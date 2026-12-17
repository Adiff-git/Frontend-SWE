import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import Button from '../../../components/Button';
import FormField from '../../../components/FormField';
import {
  createAdminVariant,
  replaceAdminVariantSpecifications,
  setAdminVariantEnabled,
  updateAdminVariant,
} from '../../../api/adminCatalog';
import { exactJsonNumber, isExactJsonNumber } from '../../../api/client';
import {
  applyThreeWayMerge,
  canonicalJson,
  computeVariantReconciliation,
  getBoundConflictChoice,
  money,
  normalizeNumericString,
  optionsMapToRows,
  rowsToOptionsMap,
  rowsToSpecDocument,
  setBoundConflictChoice,
  specDocumentToRows,
} from '../adminErrors';
import { Alert, Badge, Panel } from '../shared';
import { AdminErrorAlert } from './LiveShared';
import LiveStockDialog from './LiveStockDialog';
import { useLiveAdmin } from './liveAdminContext';

const VARIANT_MERGE_FIELDS = [
  { key: 'sku', label: 'SKU' },
  {
    key: 'amount',
    label: 'Giá bán',
    equals: (a, b) => normalizeNumericString(a) === normalizeNumericString(b),
  },
  {
    key: 'options',
    label: 'Thuộc tính biến thể (options)',
    equals: (a, b) => canonicalJson(a || {}) === canonicalJson(b || {}),
  },
  {
    key: 'technicalSpecifications',
    label: 'Thông số kỹ thuật',
    equals: (a, b) =>
      canonicalJson(a || { schema_version: 1, values: {} }) ===
      canonicalJson(b || { schema_version: 1, values: {} }),
  },
];

function toExactVndAmount(raw) {
  const clean = String(raw ?? '').trim();
  const big = BigInt(clean);
  if (big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER)) {
    return Number(clean);
  }
  return exactJsonNumber(clean);
}

function createEmptyDraft(product) {
  return {
    id: '',
    sku: '',
    amount: '',
    enabled: true,
    optionRows: [],
    specRows: [],
    revisions: {
      expectedVersion: product.version,
      expectedTaxonomyVersion: product.taxonomyVersion,
    },
  };
}

function variantToDraft(variant, product) {
  return {
    id: variant.id,
    sku: variant.sku || '',
    amount: String(variant.sellingPrice?.amount ?? ''),
    enabled: Boolean(variant.enabled),
    optionRows: optionsMapToRows(variant.options),
    specRows: specDocumentToRows(variant.technicalSpecifications),
    original: variant,
    revisions: {
      expectedVersion: product.version,
      expectedTaxonomyVersion: product.taxonomyVersion,
    },
  };
}

function formatVariantMergeValue(key, val) {
  if (key === 'amount') {
    const raw = String(val ?? '').trim();
    return /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(raw) ? money(raw) : raw || '(Trống)';
  }
  if (key === 'options') {
    const entries = Object.entries(val || {});
    return entries.length ? entries.map(([k, v]) => `${k}: ${v}`).join(', ') : '(Không có)';
  }
  if (key === 'technicalSpecifications') {
    const entries = Object.entries(val?.values || {});
    return entries.length
      ? entries
          .map(([k, v]) => {
            if (isExactJsonNumber(v)) return `${k}=${v.raw}`;
            if (v && typeof v === 'object' && 'unit' in v) {
              const numText = isExactJsonNumber(v.value) ? v.value.raw : v.value;
              return `${k}=${numText}${v.unit}`;
            }
            return `${k}=${String(v)}`;
          })
          .join(', ')
      : '(Không có)';
  }
  return val || '(Trống)';
}

export default function LiveVariantPanel({ product, onUpdated, onReloadProduct }) {
  const { notify } = useLiveAdmin();
  const [draft, setDraft] = useState(null);
  const [conflictChoices, setConflictChoices] = useState({});
  const [formError, setFormError] = useState('');
  const [rowErrors, setRowErrors] = useState({ options: {}, specs: {} });
  const [stockVariantId, setStockVariantId] = useState(null);

  const currentRevisions = {
    expectedVersion: product.version,
    expectedTaxonomyVersion: product.taxonomyVersion,
  };

  const resetMutations = () => {
    saveMutation.reset();
    specOnlyMutation.reset();
    toggleMutation.reset();
    setFormError('');
  };

  const reloadAndReset = () => {
    resetMutations();
    onReloadProduct();
  };

  const saveMutation = useMutation({
    mutationFn: async ({ targetDraft, sku, amount, options, technicalSpecifications }) => {
      const revisions = targetDraft.revisions;
      if (!targetDraft.id) {
        return createAdminVariant(product.id, {
          ...revisions,
          sku,
          sellingPrice: { amount, currency: 'VND' },
          options,
          technicalSpecifications,
          enabled: targetDraft.enabled,
        });
      }

      const orig = targetDraft.original;
      const patch = { ...revisions };
      if (sku !== orig.sku) patch.sku = sku;
      if (normalizeNumericString(targetDraft.amount) !== normalizeNumericString(orig.sellingPrice?.amount ?? '')) {
        patch.sellingPrice = { amount, currency: 'VND' };
      }
      if (canonicalJson(options) !== canonicalJson(orig.options || {})) {
        patch.options = options;
      }
      if (
        canonicalJson(technicalSpecifications) !==
        canonicalJson(orig.technicalSpecifications || { schema_version: 1, values: {} })
      ) {
        patch.technicalSpecifications = technicalSpecifications;
      }
      return updateAdminVariant(product.id, targetDraft.id, patch);
    },
    onSuccess: (res) => {
      notify(`Đã lưu biến thể ${res.variant?.sku || ''}.`);
      setDraft(null);
      setConflictChoices({});
      setFormError('');
      setRowErrors({ options: {}, specs: {} });
      onUpdated();
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ variant, enabled }) =>
      setAdminVariantEnabled(product.id, variant.id, enabled, currentRevisions),
    onSuccess: (res) => {
      notify(`Đã ${res.variant?.enabled ? 'bật' : 'tắt'} biến thể ${res.variant?.sku || ''}.`);
      onUpdated();
    },
  });

  const specOnlyMutation = useMutation({
    mutationFn: async ({ targetDraft, technicalSpecifications }) =>
      replaceAdminVariantSpecifications(product.id, targetDraft.id, {
        ...targetDraft.revisions,
        technicalSpecifications,
      }),
    onSuccess: (res) => {
      notify(`Đã cập nhật thông số kỹ thuật cho ${res.variant?.sku || ''}.`);
      setDraft(null);
      setConflictChoices({});
      setFormError('');
      setRowErrors({ options: {}, specs: {} });
      onUpdated();
    },
  });

  const handleSaveVariant = () => {
    resetMutations();
    const sku = draft.sku.trim();
    if (!sku) {
      setFormError('Vui lòng nhập SKU.');
      return;
    }
    const cleanAmount = draft.amount.trim();
    if (!cleanAmount || !/^(?:0|[1-9][0-9]*)$/.test(cleanAmount)) {
      setFormError('Giá bán phải là số nguyên không âm (VND).');
      return;
    }
    const optCheck = rowsToOptionsMap(draft.optionRows);
    const specCheck = rowsToSpecDocument(draft.specRows);
    if (!optCheck.valid || !specCheck.valid) {
      setRowErrors({ options: optCheck.rowErrors, specs: specCheck.rowErrors });
      setFormError('Kiểm tra lại thông tin thuộc tính hoặc thông số kỹ thuật.');
      return;
    }
    const amount = toExactVndAmount(cleanAmount);

    if (draft.id) {
      const orig = draft.original;
      const unchanged =
        sku === orig.sku &&
        normalizeNumericString(cleanAmount) === normalizeNumericString(orig.sellingPrice?.amount ?? '') &&
        canonicalJson(optCheck.options) === canonicalJson(orig.options || {}) &&
        canonicalJson(specCheck.document) ===
          canonicalJson(orig.technicalSpecifications || { schema_version: 1, values: {} });
      if (unchanged) {
        setFormError('Chưa có thay đổi nào trên biến thể.');
        return;
      }
    }

    saveMutation.mutate({
      targetDraft: draft,
      sku,
      amount,
      options: optCheck.options,
      technicalSpecifications: specCheck.document,
    });
  };

  const handleSaveSpecsOnly = () => {
    resetMutations();
    const specCheck = rowsToSpecDocument(draft.specRows);
    if (!specCheck.valid) {
      setRowErrors((prev) => ({ ...prev, specs: specCheck.rowErrors }));
      setFormError('Kiểm tra lại khóa và giá trị thông số kỹ thuật.');
      return;
    }
    setRowErrors((prev) => ({ ...prev, specs: {} }));
    specOnlyMutation.mutate({
      targetDraft: draft,
      technicalSpecifications: specCheck.document,
    });
  };

  const isArchived = product.status === 'ARCHIVED';
  const variants = product.variants || [];
  const isDraftPending = saveMutation.isPending || specOnlyMutation.isPending;
  const isDraftStale = Boolean(
    draft &&
      (draft.revisions.expectedVersion !== product.version ||
        draft.revisions.expectedTaxonomyVersion !== product.taxonomyVersion),
  );
  const latestServerVariant = draft?.id ? variants.find((v) => v.id === draft.id) || null : null;
  const missingOnServer = Boolean(draft?.id && !latestServerVariant);

  const variantReconRevisionKey = latestServerVariant
    ? `${product.version}:${product.taxonomyVersion}:${latestServerVariant.id}`
    : '';
  const variantRecon =
    isDraftStale && draft?.id && latestServerVariant
      ? computeVariantReconciliation({
          draft,
          latestServerVariant,
          revisionKey: variantReconRevisionKey,
          conflictChoices,
          mergeFields: VARIANT_MERGE_FIELDS,
        })
      : null;

  const recon = variantRecon?.recon || null;
  const localRowsInvalid = Boolean(variantRecon?.localRowsInvalid);
  const canApplyRebase = Boolean(variantRecon ? variantRecon.canApply : !draft?.id);

  const handleRebaseDraft = () => {
    resetMutations();
    if (!draft.id) {
      setDraft((prev) => (prev ? { ...prev, revisions: currentRevisions } : prev));
      return;
    }
    if (!latestServerVariant || !variantRecon) return;
    if (variantRecon.localRowsInvalid) {
      setRowErrors({
        options: variantRecon.optCheck.rowErrors,
        specs: variantRecon.specCheck.rowErrors,
      });
      setFormError('Hoàn thiện hoặc xóa các dòng thuộc tính/thông số chưa hợp lệ trước khi hợp nhất phiên bản.');
      return;
    }
    if (!variantRecon.bound.allValid) return;
    const { baseSnap, localSnap, serverSnap, bound } = variantRecon;
    const merged = applyThreeWayMerge(
      baseSnap,
      localSnap,
      serverSnap,
      VARIANT_MERGE_FIELDS,
      bound.choices,
    );
    const optionsFromServer =
      VARIANT_MERGE_FIELDS[2].equals(merged.options, serverSnap.options) &&
      !VARIANT_MERGE_FIELDS[2].equals(localSnap.options, serverSnap.options);
    const specsFromServer =
      VARIANT_MERGE_FIELDS[3].equals(merged.technicalSpecifications, serverSnap.technicalSpecifications) &&
      !VARIANT_MERGE_FIELDS[3].equals(
        localSnap.technicalSpecifications,
        serverSnap.technicalSpecifications,
      );

    setConflictChoices({});
    setRowErrors({ options: {}, specs: {} });
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            sku: merged.sku,
            amount: merged.amount,
            optionRows: optionsFromServer ? optionsMapToRows(merged.options) : prev.optionRows,
            specRows: specsFromServer
              ? specDocumentToRows(merged.technicalSpecifications)
              : prev.specRows,
            original: latestServerVariant,
            revisions: currentRevisions,
          }
        : prev,
    );
  };

  return (
    <Panel
      title="Biến thể & thông số kỹ thuật"
      description="Phiên bản sản phẩm hiện tại dùng để khóa đồng bộ khi lưu."
      actions={
        <Button
          type="button"
          size="compact"
          emphasis="outline"
          disabled={isDraftPending || isArchived}
          onClick={() => {
            setRowErrors({ options: {}, specs: {} });
            setConflictChoices({});
            resetMutations();
            setDraft(createEmptyDraft(product));
          }}
        >
          Thêm biến thể
        </Button>
      }
    >
      {isArchived && (
        <Alert>
          Sản phẩm đang ở trạng thái <strong>Đã lưu trữ</strong>. Khôi phục sản phẩm trước khi thêm, chỉnh sửa biến thể hoặc điều chỉnh tồn kho.
        </Alert>
      )}
      {toggleMutation.error && (
        <AdminErrorAlert
          error={toggleMutation.error}
          onReload={reloadAndReset}
          onRetry={reloadAndReset}
        />
      )}

      {variants.length === 0 ? (
        <p className="admin-helper">Sản phẩm chưa có biến thể nào. Cần ít nhất 1 biến thể đang bật để đăng bán.</p>
      ) : (
        <div className="admin-form">
          {variants.map((v) => (
            <fieldset className="admin-variant" key={v.id}>
              <legend>
                {v.sku} · {money(v.sellingPrice?.amount)}
              </legend>
              <div className="admin-actions" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <div className="admin-actions">
                  <Badge tone={v.enabled ? 'success' : 'neutral'}>
                    {v.enabled ? 'Đang bật' : 'Đang tắt'}
                  </Badge>
                  {Object.entries(v.options || {}).map(([k, val]) => (
                    <Badge key={k} tone="brand">{k}: {val}</Badge>
                  ))}
                </div>
                <div className="admin-actions">
                  <Button
                    type="button"
                    size="compact"
                    emphasis="outline"
                    disabled={isArchived}
                    onClick={() => setStockVariantId(v.id)}
                  >
                    Tồn kho
                  </Button>
                  <Button
                    type="button"
                    size="compact"
                    emphasis="outline"
                    disabled={toggleMutation.isPending || isArchived}
                    onClick={() => toggleMutation.mutate({ variant: v, enabled: !v.enabled })}
                  >
                    {v.enabled ? 'Tắt' : 'Bật'}
                  </Button>
                  <Button
                    type="button"
                    size="compact"
                    disabled={isDraftPending || isArchived}
                    onClick={() => {
                      setConflictChoices({});
                      setRowErrors({ options: {}, specs: {} });
                      resetMutations();
                      setDraft(variantToDraft(v, product));
                    }}
                  >
                    Sửa
                  </Button>
                </div>
              </div>
              {Object.keys(v.technicalSpecifications?.values || {}).length > 0 && (
                <small className="admin-block-muted">
                  Thông số:{' '}
                  {Object.entries(v.technicalSpecifications.values)
                    .map(([k, val]) => {
                      if (isExactJsonNumber(val)) return `${k}=${val.raw}`;
                      if (val && typeof val === 'object' && 'unit' in val) {
                        const numText = isExactJsonNumber(val.value) ? val.value.raw : val.value;
                        return `${k}=${numText}${val.unit}`;
                      }
                      return `${k}=${String(val)}`;
                    })
                    .join(' · ')}
                </small>
              )}
            </fieldset>
          ))}
        </div>
      )}

      {draft && (
        <fieldset className="admin-variant" style={{ marginTop: 20 }}>
          <legend>{draft.id ? `Chỉnh sửa biến thể: ${draft.sku}` : 'Thêm biến thể mới'}</legend>
          <div className="admin-form">
            {isDraftStale && (
              <Alert>
                {missingOnServer ? (
                  <>
                    <strong>Biến thể đang chỉnh sửa không còn tồn tại trên máy chủ (v{product.version}).</strong>{' '}
                    <button
                      type="button"
                      className="admin-text-link"
                      disabled={isDraftPending}
                      onClick={() => {
                        resetMutations();
                        setConflictChoices({});
                        setDraft(null);
                      }}
                    >
                      Đóng bản nháp
                    </button>
                  </>
                ) : (
                  <div>
                    <strong>
                      Dữ liệu máy chủ đã thay đổi từ v{draft.revisions.expectedVersion} sang v{product.version}.
                    </strong>
                    {recon?.autoMerged?.length > 0 && (
                      <p style={{ margin: '4px 0' }}>
                        Trường bạn chưa sửa sẽ tự động cập nhật theo máy chủ:{' '}
                        {recon.autoMerged.map((m) => m.label).join(', ')}.
                      </p>
                    )}
                    {localRowsInvalid && (
                      <p style={{ margin: '4px 0', fontWeight: 500 }}>
                        Lưu ý: Có dòng{' '}
                        {[
                          variantRecon?.localOptionsInvalid && 'thuộc tính biến thể',
                          variantRecon?.localSpecsInvalid && 'thông số kỹ thuật',
                        ]
                          .filter(Boolean)
                          .join(' và ')}{' '}
                        chưa hợp lệ. Hãy hoàn thiện hoặc xóa dòng đó trước khi áp dụng cập nhật phiên bản (để không làm mất dữ liệu đang nhập).
                      </p>
                    )}
                    {recon?.hasConflicts && (
                      <div style={{ margin: '8px 0' }}>
                        <p style={{ margin: '0 0 6px' }}>
                          Các trường sau bị sửa từ cả hai phía — hãy chọn giá trị muốn giữ:
                        </p>
                        {recon.conflicts.map((c) => (
                          <div key={c.key} style={{ marginBottom: 8 }}>
                            <strong>{c.label}:</strong>
                            <div className="admin-actions" style={{ marginTop: 4 }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <input
                                  type="radio"
                                  name={`variant-conflict-${variantReconRevisionKey}-${c.key}`}
                                  checked={
                                    getBoundConflictChoice(conflictChoices, variantReconRevisionKey, c) === 'local'
                                  }
                                  onChange={() =>
                                    setConflictChoices((prev) =>
                                      setBoundConflictChoice(prev, variantReconRevisionKey, c, 'local'),
                                    )
                                  }
                                />
                                <span>Bản nháp: {formatVariantMergeValue(c.key, c.local)}</span>
                              </label>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <input
                                  type="radio"
                                  name={`variant-conflict-${variantReconRevisionKey}-${c.key}`}
                                  checked={
                                    getBoundConflictChoice(conflictChoices, variantReconRevisionKey, c) === 'server'
                                  }
                                  onChange={() =>
                                    setConflictChoices((prev) =>
                                      setBoundConflictChoice(prev, variantReconRevisionKey, c, 'server'),
                                    )
                                  }
                                />
                                <span>Máy chủ: {formatVariantMergeValue(c.key, c.server)}</span>
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="admin-actions" style={{ marginTop: 8 }}>
                      <Button
                        type="button"
                        size="compact"
                        disabled={isDraftPending || !canApplyRebase}
                        onClick={handleRebaseDraft}
                      >
                        {recon?.hasConflicts
                          ? `Áp dụng lựa chọn & cập nhật phiên bản (v${product.version})`
                          : `Giữ bản nháp & cập nhật phiên bản (v${product.version})`}
                      </Button>
                      <Button
                        type="button"
                        size="compact"
                        emphasis="outline"
                        disabled={isDraftPending}
                        onClick={() => {
                          resetMutations();
                          setConflictChoices({});
                          setRowErrors({ options: {}, specs: {} });
                          setDraft(
                            latestServerVariant
                              ? variantToDraft(latestServerVariant, product)
                              : createEmptyDraft(product),
                          );
                        }}
                      >
                        Hủy bản nháp &amp; tải bản máy chủ
                      </Button>
                    </div>
                  </div>
                )}
              </Alert>
            )}

            <div className="admin-field-grid">
              <FormField
                label="SKU *"
                value={draft.sku}
                disabled={isDraftPending}
                onChange={(e) => setDraft((p) => ({ ...p, sku: e.target.value }))}
                required
              />
              <FormField
                label="Giá bán (VND) *"
                type="text"
                inputMode="numeric"
                value={draft.amount}
                disabled={isDraftPending}
                onChange={(e) => setDraft((p) => ({ ...p, amount: e.target.value }))}
                required
              />
            </div>

            {!draft.id && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  disabled={isDraftPending}
                  onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                />
                Bật biến thể ngay khi tạo
              </label>
            )}

            <div>
              <div className="admin-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong>Thuộc tính biến thể (options)</strong>
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={isDraftPending}
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      optionRows: [...p.optionRows, { id: crypto.randomUUID(), key: '', value: '' }],
                    }))
                  }
                >
                  Thêm thuộc tính
                </Button>
              </div>
              {draft.optionRows.map((row) => {
                const err = rowErrors.options?.[row.id] || {};
                return (
                  <div className="admin-spec-row" key={row.id} style={{ marginBottom: 8 }}>
                    <FormField
                      label="Tên (vd: color)"
                      value={row.key}
                      error={err.key}
                      disabled={isDraftPending}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          optionRows: p.optionRows.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)),
                        }))
                      }
                    />
                    <FormField
                      label="Giá trị (vd: Titan)"
                      value={row.value}
                      error={err.value}
                      disabled={isDraftPending}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          optionRows: p.optionRows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                        }))
                      }
                    />
                    <Button
                      type="button"
                      size="compact"
                      emphasis="outline"
                      disabled={isDraftPending}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          optionRows: p.optionRows.filter((r) => r.id !== row.id),
                        }))
                      }
                    >
                      Gỡ
                    </Button>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="admin-actions" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <strong>Thông số kỹ thuật (schema v1)</strong>
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={isDraftPending}
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      specRows: [...p.specRows, { id: crypto.randomUUID(), key: '', type: 'string', value: '', unit: '' }],
                    }))
                  }
                >
                  Thêm thông số
                </Button>
              </div>
              {draft.specRows.map((row) => {
                const err = rowErrors.specs?.[row.id] || {};
                return (
                  <div className="admin-spec-row" key={row.id} style={{ marginBottom: 8, gridTemplateColumns: '1fr 120px 1fr auto' }}>
                    <FormField
                      label="Khóa (a-z0-9_)"
                      value={row.key}
                      error={err.key}
                      disabled={isDraftPending}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          specRows: p.specRows.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)),
                        }))
                      }
                    />
                    <FormField
                      as="select"
                      label="Kiểu"
                      value={row.type}
                      disabled={isDraftPending}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          specRows: p.specRows.map((r) =>
                            r.id === row.id
                              ? { ...r, type: e.target.value, value: e.target.value === 'boolean' ? 'true' : r.value }
                              : r,
                          ),
                        }))
                      }
                    >
                      <option value="string">Chuỗi</option>
                      <option value="number">Số</option>
                      <option value="boolean">Đúng/Sai</option>
                      <option value="quantity">Số + đơn vị</option>
                    </FormField>
                    {row.type === 'boolean' ? (
                      <FormField
                        as="select"
                        label="Giá trị"
                        value={row.value}
                        error={err.value}
                        disabled={isDraftPending}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            specRows: p.specRows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                          }))
                        }
                      >
                        <option value="true">true</option>
                        <option value="false">false</option>
                      </FormField>
                    ) : row.type === 'quantity' ? (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <FormField
                          label="Số"
                          type="text"
                          inputMode="decimal"
                          value={row.value}
                          error={err.value}
                          disabled={isDraftPending}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              specRows: p.specRows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                            }))
                          }
                        />
                        <FormField
                          label="Đơn vị"
                          value={row.unit}
                          error={err.unit}
                          disabled={isDraftPending}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              specRows: p.specRows.map((r) => (r.id === row.id ? { ...r, unit: e.target.value } : r)),
                            }))
                          }
                        />
                      </div>
                    ) : (
                      <FormField
                        label="Giá trị"
                        type="text"
                        inputMode={row.type === 'number' ? 'decimal' : undefined}
                        value={row.value}
                        error={err.value}
                        disabled={isDraftPending}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            specRows: p.specRows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)),
                          }))
                        }
                      />
                    )}
                    <Button
                      type="button"
                      size="compact"
                      emphasis="outline"
                      disabled={isDraftPending}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          specRows: p.specRows.filter((r) => r.id !== row.id),
                        }))
                      }
                    >
                      Gỡ
                    </Button>
                  </div>
                );
              })}
            </div>

            {formError && <AdminErrorAlert error={formError} />}
            {saveMutation.error && (
              <AdminErrorAlert error={saveMutation.error} onReload={reloadAndReset} />
            )}
            {specOnlyMutation.error && (
              <AdminErrorAlert error={specOnlyMutation.error} onReload={reloadAndReset} />
            )}

            <div className="admin-actions">
              <Button
                type="button"
                size="compact"
                emphasis="outline"
                disabled={isDraftPending}
                onClick={() => {
                  setConflictChoices({});
                  setDraft(null);
                }}
              >
                Đóng
              </Button>
              <Button
                type="button"
                size="compact"
                disabled={isDraftPending || missingOnServer || isDraftStale || isArchived}
                onClick={handleSaveVariant}
              >
                {saveMutation.isPending ? 'Đang lưu…' : draft.id ? 'Lưu biến thể' : 'Tạo biến thể'}
              </Button>
              {draft.id && (
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={isDraftPending || missingOnServer || isDraftStale || isArchived}
                  onClick={handleSaveSpecsOnly}
                >
                  {specOnlyMutation.isPending ? 'Đang lưu thông số…' : 'Chỉ thay thông số (PUT)'}
                </Button>
              )}
            </div>
          </div>
        </fieldset>
      )}

      {stockVariantId && (
        <LiveStockDialog
          key={stockVariantId}
          variantId={stockVariantId}
          onClose={() => setStockVariantId(null)}
        />
      )}
    </Panel>
  );
}
