import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import {
  createAdminProduct,
  getAdminProduct,
  listAdminBrands,
  listAdminCategories,
  listAllAdminTaxonomy,
  transitionAdminProduct,
  updateAdminProduct,
} from '../../../api/adminCatalog';
import useAuth from '../../../hooks/useAuth';
import {
  applyThreeWayMerge,
  getBoundConflictChoice,
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_TONES,
  reconcileThreeWay,
  resolveBoundConflictChoices,
  setBoundConflictChoice,
} from '../adminErrors';
import { Alert, Badge, Empty, PageHeading, Panel } from '../shared';
import LiveGalleryPanel from './LiveGalleryPanel';
import { AdminErrorAlert } from './LiveShared';
import LiveVariantPanel from './LiveVariantPanel';
import { useLiveAdmin } from './liveAdminContext';

const LIFECYCLE_BUTTONS = {
  DRAFT: [
    ['publish', 'Đăng bán', 'primary'],
    ['archive', 'Lưu trữ', 'danger'],
  ],
  PUBLISHED: [
    ['unpublish', 'Tạm ẩn', 'outline'],
    ['archive', 'Lưu trữ', 'danger'],
  ],
  UNPUBLISHED: [
    ['publish', 'Đăng bán lại', 'primary'],
    ['archive', 'Lưu trữ', 'danger'],
  ],
  ARCHIVED: [['restore', 'Khôi phục về nháp', 'outline']],
};

const PRODUCT_MERGE_FIELDS = [
  { key: 'name', label: 'Tên sản phẩm' },
  { key: 'categoryId', label: 'Danh mục' },
  { key: 'brandId', label: 'Thương hiệu' },
  { key: 'description', label: 'Mô tả sản phẩm' },
];

function fieldsFromDetail(detail) {
  return {
    name: detail?.name || '',
    description: detail?.description ?? '',
    categoryId: detail?.category?.id || '',
    brandId: detail?.brand?.id || '',
  };
}

function formatProductFieldValue(key, value, categories, brands) {
  if (key === 'categoryId') {
    return categories.find((c) => c.id === value)?.name || value || '(Trống)';
  }
  if (key === 'brandId') {
    if (!value) return 'Không chọn thương hiệu';
    return brands.find((b) => b.id === value)?.name || value;
  }
  return value ? String(value) : '(Trống)';
}

function ProductGeneralForm({
  isNew,
  productId,
  detail,
  categories,
  brands,
  returnTo,
  onSavedDetail,
  onRefresh,
}) {
  const { notify } = useLiveAdmin();
  const navigate = useNavigate();

  const [draft, setDraft] = useState(null);
  const [conflictChoices, setConflictChoices] = useState({});
  const [validationError, setValidationError] = useState('');

  const serverFields = fieldsFromDetail(detail);
  const currentFields = draft ? draft.fields : serverFields;

  const updateField = (key, value) => {
    setValidationError('');
    setDraft((prev) => {
      const base = prev || {
        fields: serverFields,
        baselineFields: serverFields,
        revisions: {
          expectedVersion: detail?.version ?? '0',
          expectedTaxonomyVersion: detail?.taxonomyVersion ?? '0',
        },
      };
      return {
        ...base,
        fields: { ...base.fields, [key]: value },
      };
    });
  };

  const saveMutation = useMutation({
    mutationFn: async ({ fields, baselineFields, revisions, trimmedName, selectedBrand }) => {
      if (isNew) {
        return createAdminProduct({
          name: trimmedName,
          categoryId: fields.categoryId,
          ...(fields.brandId && selectedBrand
            ? { brandId: fields.brandId, expectedBrandVersion: selectedBrand.version }
            : {}),
          ...(fields.description.trim() ? { description: fields.description.trim() } : {}),
        });
      }

      const patch = {
        expectedVersion: revisions.expectedVersion,
        expectedTaxonomyVersion: revisions.expectedTaxonomyVersion,
      };
      if (trimmedName !== baselineFields.name) patch.name = trimmedName;
      if (fields.categoryId !== baselineFields.categoryId) patch.categoryId = fields.categoryId;

      if (fields.description !== baselineFields.description) {
        patch.description = fields.description === '' ? null : fields.description;
      }

      if (fields.brandId !== baselineFields.brandId) {
        if (!fields.brandId) {
          patch.brandId = null;
        } else {
          patch.brandId = fields.brandId;
          patch.expectedBrandVersion = selectedBrand.version;
        }
      }

      return updateAdminProduct(productId, patch);
    },
    onSuccess: (saved) => {
      setDraft(null);
      setConflictChoices({});
      setValidationError('');
      onSavedDetail(saved);
      if (isNew) {
        notify(`Đã tạo sản phẩm nháp "${saved.name}". Tiếp tục thêm biến thể và ảnh bên dưới.`);
        navigate(`/admin/products/${saved.id}/edit`, { replace: true, state: { returnTo } });
      } else {
        notify('Đã cập nhật thông tin sản phẩm.');
      }
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setValidationError('');
    saveMutation.reset();

    const trimmedName = currentFields.name.trim();
    if (!trimmedName) {
      setValidationError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!currentFields.categoryId) {
      setValidationError('Vui lòng chọn danh mục.');
      return;
    }

    const baselineFields = draft ? draft.baselineFields : serverFields;
    const brandChanged = isNew || currentFields.brandId !== baselineFields.brandId;
    const selectedBrand = currentFields.brandId
      ? brands.find((b) => b.id === currentFields.brandId)
      : null;
    if (brandChanged && currentFields.brandId && !selectedBrand) {
      setValidationError('Không tìm thấy phiên bản thương hiệu được chọn.');
      return;
    }

    const revisions = draft
      ? draft.revisions
      : {
          expectedVersion: detail?.version ?? '0',
          expectedTaxonomyVersion: detail?.taxonomyVersion ?? '0',
        };

    if (!isNew) {
      const hasChanges =
        trimmedName !== baselineFields.name ||
        currentFields.categoryId !== baselineFields.categoryId ||
        currentFields.description !== baselineFields.description ||
        currentFields.brandId !== baselineFields.brandId;
      if (!hasChanges) {
        setValidationError('Chưa có thay đổi nào ở thông tin chung.');
        return;
      }
    }

    saveMutation.mutate({
      fields: currentFields,
      baselineFields,
      revisions,
      trimmedName,
      selectedBrand,
    });
  };

  const serverAdvanced = Boolean(
    !isNew &&
      draft &&
      detail &&
      (draft.revisions.expectedVersion !== detail.version ||
        draft.revisions.expectedTaxonomyVersion !== detail.taxonomyVersion),
  );

  const recon = serverAdvanced
    ? reconcileThreeWay(draft.baselineFields, draft.fields, serverFields, PRODUCT_MERGE_FIELDS)
    : null;
  const conflictRevisionKey = detail ? `${detail.version}:${detail.taxonomyVersion}` : '';
  const boundChoices = recon
    ? resolveBoundConflictChoices(conflictChoices, conflictRevisionKey, recon.conflicts)
    : { allValid: false, choices: {} };
  const allConflictsChosen = Boolean(recon && boundChoices.allValid);

  const handleApplyReconciledRebase = () => {
    if (!recon || !boundChoices.allValid) return;
    const mergedFields = applyThreeWayMerge(
      draft.baselineFields,
      draft.fields,
      serverFields,
      PRODUCT_MERGE_FIELDS,
      boundChoices.choices,
    );
    saveMutation.reset();
    setValidationError('');
    setConflictChoices({});
    const isNowClean = PRODUCT_MERGE_FIELDS.every((f) => mergedFields[f.key] === serverFields[f.key]);
    if (isNowClean) {
      setDraft(null);
      return;
    }
    setDraft({
      fields: mergedFields,
      baselineFields: serverFields,
      revisions: {
        expectedVersion: detail.version,
        expectedTaxonomyVersion: detail.taxonomyVersion,
      },
    });
  };

  const isArchived = !isNew && detail?.status === 'ARCHIVED';
  const hasCurrentCat = categories.some((c) => c.id === currentFields.categoryId);
  const hasCurrentBrand = brands.some((b) => b.id === currentFields.brandId);

  return (
    <Panel title="Thông tin chung">
      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        {isArchived && (
          <Alert>
            Sản phẩm đang ở trạng thái <strong>Đã lưu trữ</strong>. Hãy khôi phục sản phẩm ở cột bên phải trước khi chỉnh sửa thông tin chung.
          </Alert>
        )}
        {serverAdvanced && recon && (
          <Alert>
            <div>
              <strong>
                Sản phẩm đã chuyển sang phiên bản v{detail.version} (Taxonomy v{detail.taxonomyVersion}).
              </strong>
              {recon.autoMerged.length > 0 && (
                <p style={{ margin: '4px 0' }}>
                  Trường bạn chưa chỉnh sửa sẽ tự động cập nhật theo máy chủ:{' '}
                  {recon.autoMerged.map((m) => m.label).join(', ')}.
                </p>
              )}
              {recon.autoMerged.length === 0 && !recon.hasConflicts && (
                <p style={{ margin: '4px 0' }}>
                  Thay đổi trên máy chủ (ảnh, biến thể hoặc trạng thái) không xung đột với thông tin chung.
                </p>
              )}
              {recon.hasConflicts && (
                <div style={{ margin: '8px 0' }}>
                  <p style={{ margin: '0 0 6px' }}>
                    Các trường sau có thay đổi từ cả hai phía — hãy chọn giá trị muốn giữ trước khi cập nhật mốc phiên bản:
                  </p>
                  {recon.conflicts.map((c) => (
                    <div key={c.key} style={{ marginBottom: 8 }}>
                      <strong>{c.label}:</strong>
                      <div className="admin-actions" style={{ marginTop: 4 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="radio"
                            name={`product-conflict-${conflictRevisionKey}-${c.key}`}
                            checked={getBoundConflictChoice(conflictChoices, conflictRevisionKey, c) === 'local'}
                            onChange={() =>
                              setConflictChoices((prev) =>
                                setBoundConflictChoice(prev, conflictRevisionKey, c, 'local'),
                              )
                            }
                          />
                          <span>Bản nháp: {formatProductFieldValue(c.key, c.local, categories, brands)}</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="radio"
                            name={`product-conflict-${conflictRevisionKey}-${c.key}`}
                            checked={getBoundConflictChoice(conflictChoices, conflictRevisionKey, c) === 'server'}
                            onChange={() =>
                              setConflictChoices((prev) =>
                                setBoundConflictChoice(prev, conflictRevisionKey, c, 'server'),
                              )
                            }
                          />
                          <span>Máy chủ: {formatProductFieldValue(c.key, c.server, categories, brands)}</span>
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
                  disabled={saveMutation.isPending || !allConflictsChosen}
                  onClick={handleApplyReconciledRebase}
                >
                  {recon.hasConflicts
                    ? `Áp dụng lựa chọn & cập nhật phiên bản (v${detail.version})`
                    : `Giữ bản nháp & cập nhật phiên bản (v${detail.version})`}
                </Button>
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={saveMutation.isPending}
                  onClick={() => {
                    saveMutation.reset();
                    setValidationError('');
                    setConflictChoices({});
                    setDraft(null);
                  }}
                >
                  Hủy bản nháp &amp; tải bản máy chủ
                </Button>
              </div>
            </div>
          </Alert>
        )}

        <FormField
          label="Tên sản phẩm *"
          value={currentFields.name}
          disabled={saveMutation.isPending || isArchived}
          onChange={(e) => updateField('name', e.target.value)}
          required
        />

        <div className="admin-field-grid">
          <FormField
            as="select"
            label="Danh mục *"
            value={currentFields.categoryId}
            disabled={saveMutation.isPending || isArchived}
            onChange={(e) => updateField('categoryId', e.target.value)}
            required
          >
            <option value="">Chọn danh mục</option>
            {!hasCurrentCat && currentFields.categoryId && detail?.category && (
              <option value={detail.category.id}>{detail.category.name}</option>
            )}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </FormField>

          <FormField
            as="select"
            label="Thương hiệu"
            value={currentFields.brandId}
            disabled={saveMutation.isPending || isArchived}
            onChange={(e) => updateField('brandId', e.target.value)}
          >
            <option value="">Không chọn thương hiệu</option>
            {!hasCurrentBrand && currentFields.brandId && detail?.brand && (
              <option value={detail.brand.id}>{detail.brand.name} ({detail.brand.code})</option>
            )}
            {brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
            ))}
          </FormField>
        </div>

        <FormField
          as="textarea"
          rows={4}
          label="Mô tả sản phẩm"
          value={currentFields.description}
          disabled={saveMutation.isPending || isArchived}
          onChange={(e) => updateField('description', e.target.value)}
        />

        {validationError && <AdminErrorAlert error={validationError} />}
        {saveMutation.error && (
          <AdminErrorAlert
            error={saveMutation.error}
            onReload={() => {
              saveMutation.reset();
              onRefresh();
            }}
          />
        )}

        <div className="admin-actions">
          <Button type="submit" size="compact" disabled={saveMutation.isPending || isArchived || serverAdvanced}>
            {saveMutation.isPending ? 'Đang lưu…' : isNew ? 'Tạo bản nháp sản phẩm' : 'Lưu thông tin chung'}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export default function LiveProductEditor() {
  const { productId } = useParams();
  const isNew = !productId;
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const returnTo = /^\/admin\/products(?:\?|$)/.test(location.state?.returnTo || '')
    ? location.state.returnTo
    : '/admin/products';

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'all', generation],
    queryFn: ({ signal }) => listAllAdminTaxonomy(listAdminCategories, { sort: 'name,asc', signal }),
    staleTime: 60 * 1000,
    retry: false,
  });

  const brandsQuery = useQuery({
    queryKey: ['admin', 'brands', 'all', generation],
    queryFn: ({ signal }) => listAllAdminTaxonomy(listAdminBrands, { sort: 'name,asc', signal }),
    staleTime: 60 * 1000,
    retry: false,
  });

  const productQuery = useQuery({
    queryKey: ['admin', 'products', 'detail', productId, generation],
    queryFn: ({ signal }) => getAdminProduct(productId, { signal }),
    enabled: !isNew,
    retry: false,
  });

  const detail = productQuery.data;
  const brands = brandsQuery.data?.items || [];
  const categories = categoriesQuery.data?.items || [];

  const transitionMutation = useMutation({
    mutationFn: (action) =>
      transitionAdminProduct(productId, action, {
        expectedVersion: detail.version,
        expectedTaxonomyVersion: detail.taxonomyVersion,
      }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'products', 'list'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      queryClient.setQueryData(['admin', 'products', 'detail', productId, generation], saved);
      setConfirmArchive(false);
      notify(`Trạng thái sản phẩm đã chuyển sang ${PRODUCT_STATUS_LABELS[saved.status] || saved.status}.`);
    },
  });

  const refreshDetail = () => {
    transitionMutation.reset();
    queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'brands'] });
    if (!isNew) {
      productQuery.refetch();
    }
  };

  const handleSavedDetail = (saved) => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'products', 'list'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    if (!isNew) {
      queryClient.setQueryData(['admin', 'products', 'detail', productId, generation], saved);
    }
  };

  if (!isNew && productQuery.isPending && !detail) {
    return <div className="admin-loading" role="status">Đang tải chi tiết sản phẩm…</div>;
  }

  if (!isNew && productQuery.error && !detail) {
    return (
      <Empty title="Không thể tải sản phẩm" description="Sản phẩm không tồn tại hoặc bạn không có quyền xem.">
        <AdminErrorAlert error={productQuery.error} onReload={refreshDetail} onRetry={refreshDetail} />
        <Button size="compact" onClick={() => navigate(returnTo)}>Về danh sách sản phẩm</Button>
      </Empty>
    );
  }

  const readiness = detail?.publicationReadiness;

  return (
    <>
      <PageHeading title={isNew ? 'Thêm sản phẩm mới' : `Chỉnh sửa: ${detail?.name || ''}`}>
        <Button type="button" size="compact" emphasis="outline" onClick={() => navigate(returnTo)}>
          Về danh sách sản phẩm
        </Button>
      </PageHeading>

      {(categoriesQuery.error || brandsQuery.error) && (
        <AdminErrorAlert
          error={categoriesQuery.error || brandsQuery.error}
          onRetry={() => {
            if (categoriesQuery.error) categoriesQuery.refetch();
            if (brandsQuery.error) brandsQuery.refetch();
          }}
        />
      )}

      {!isNew && productQuery.error && detail && (
        <AdminErrorAlert error={productQuery.error} onReload={refreshDetail} onRetry={refreshDetail} />
      )}

      <div className="admin-editor">
        <div className="admin-editor-main">
          <ProductGeneralForm
            key={detail?.id || 'new'}
            isNew={isNew}
            productId={productId}
            detail={detail}
            categories={categories}
            brands={brands}
            returnTo={returnTo}
            onSavedDetail={handleSavedDetail}
            onRefresh={refreshDetail}
          />

          {!isNew && detail && (
            <>
              <LiveVariantPanel
                product={detail}
                onUpdated={refreshDetail}
                onReloadProduct={refreshDetail}
              />
              <LiveGalleryPanel
                product={detail}
                onUpdated={refreshDetail}
                onReloadProduct={refreshDetail}
              />
            </>
          )}
        </div>

        <aside className="admin-editor-aside">
          {!isNew && detail ? (
            <>
              <Panel title="Trạng thái & vòng đời">
                <div className="admin-form">
                  <div className="admin-actions">
                    <Badge tone={PRODUCT_STATUS_TONES[detail.status] || 'neutral'}>
                      {PRODUCT_STATUS_LABELS[detail.status] || detail.status}
                    </Badge>
                    <small>Product v{detail.version} · Taxonomy v{detail.taxonomyVersion}</small>
                  </div>

                  {transitionMutation.error && (
                    <AdminErrorAlert error={transitionMutation.error} onReload={refreshDetail} />
                  )}

                  <div className="admin-actions">
                    {(LIFECYCLE_BUTTONS[detail.status] || []).map(([action, label, style]) => (
                      <Button
                        key={action}
                        type="button"
                        size="compact"
                        emphasis={style === 'outline' ? 'outline' : undefined}
                        intent={style === 'danger' ? 'danger' : undefined}
                        disabled={transitionMutation.isPending}
                        onClick={() => {
                          if (action === 'archive') {
                            transitionMutation.reset();
                            setConfirmArchive(true);
                          } else {
                            transitionMutation.mutate(action);
                          }
                        }}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
              </Panel>

              <Panel title="Điều kiện đăng bán">
                <div className="admin-form">
                  <Badge tone={readiness?.eligible ? 'success' : 'warning'}>
                    {readiness?.eligible ? 'Đủ điều kiện đăng bán' : 'Chưa đủ điều kiện đăng bán'}
                  </Badge>
                  {(readiness?.violations || []).length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {readiness.violations.map((v, i) => (
                        <li key={`${v.code}-${i}`}>
                          <strong>{v.path}</strong>: {v.message || v.code}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" className="admin-text-link" onClick={refreshDetail}>
                    Tải lại từ máy chủ
                  </button>
                </div>
              </Panel>
            </>
          ) : (
            <Panel title="Hướng dẫn">
              <p className="admin-helper">
                Tạo sản phẩm nháp trước, sau đó hệ thống sẽ mở phần quản lý biến thể, thông số kỹ thuật và thư viện ảnh.
              </p>
            </Panel>
          )}
        </aside>
      </div>

      <Dialog
        open={confirmArchive}
        title="Lưu trữ sản phẩm?"
        dismissible={!transitionMutation.isPending}
        onClose={() => {
          if (!transitionMutation.isPending) setConfirmArchive(false);
        }}
      >
        <p>
          Xác nhận chuyển sản phẩm <strong>{detail?.name}</strong> sang trạng thái <strong>Đã lưu trữ</strong>? Sản phẩm sẽ bị ẩn khỏi cửa hàng và khóa chỉnh sửa cho đến khi được khôi phục.
        </p>
        {transitionMutation.error && (
          <AdminErrorAlert error={transitionMutation.error} onReload={refreshDetail} />
        )}
        <div className="admin-dialog-actions">
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={transitionMutation.isPending}
            onClick={() => setConfirmArchive(false)}
          >
            Hủy
          </Button>
          <Button
            type="button"
            size="compact"
            intent="danger"
            loading={transitionMutation.isPending}
            onClick={() => transitionMutation.mutate('archive')}
          >
            Xác nhận lưu trữ
          </Button>
        </div>
      </Dialog>
    </>
  );
}
