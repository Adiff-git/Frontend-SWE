import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import FormField from '../../../components/FormField';
import {
  createAdminBrand,
  createAdminCategory,
  deleteAdminBrand,
  deleteAdminCategory,
  listAllAdminTaxonomy,
  listAdminBrands,
  listAdminCategories,
  updateAdminBrand,
  updateAdminCategory,
} from '../../../api/adminCatalog';
import useAuth from '../../../hooks/useAuth';
import {
  applyThreeWayMerge,
  computeTaxonomyReconciliation,
  getBoundConflictChoice,
  reconcileThreeWay,
  setBoundConflictChoice,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const BRAND_CODE_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const CATEGORY_MERGE_FIELDS = [
  { key: 'name', label: 'Tên danh mục' },
  { key: 'parentCategoryId', label: 'Danh mục cha' },
];

const BRAND_MERGE_FIELDS = [{ key: 'name', label: 'Tên thương hiệu' }];

function buildCategoryRows(items, q) {
  if (q) {
    const lower = q.toLowerCase();
    return items.filter((c) => c.name.toLowerCase().includes(lower)).map((c) => ({ ...c, depth: 0 }));
  }
  const byParent = new Map();
  items.forEach((item) => {
    const key = item.parentCategoryId || '';
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(item);
  });
  const rows = [];
  const visited = new Set();
  const visit = (parentId = '', depth = 0) => {
    (byParent.get(parentId) || []).forEach((item) => {
      if (visited.has(item.id)) return;
      visited.add(item.id);
      rows.push({ ...item, depth });
      visit(item.id, depth + 1);
    });
  };
  visit('', 0);
  // Append any orphan rows whose parent wasn't visited
  items.forEach((item) => {
    if (!visited.has(item.id)) rows.push({ ...item, depth: 0 });
  });
  return rows;
}

export default function LiveTaxonomyScreen({ kind }) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState();

  const isCategory = kind === 'categories';
  const noun = isCategory ? 'danh mục' : 'thương hiệu';
  const q = params.get('q') || '';

  const [draft, setDraft] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [serverSyncNotice, setServerSyncNotice] = useState(null);
  const [pendingConflict, setPendingConflict] = useState(null);
  const [conflictChoices, setConflictChoices] = useState({});
  const [isReloading, setIsReloading] = useState(false);
  const [reloadError, setReloadError] = useState(null);

  const draftRef = useRef(draft);
  const reloadSeqRef = useRef(0);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const listQuery = useQuery({
    queryKey: ['admin', kind, 'all', generation],
    queryFn: ({ signal }) =>
      listAllAdminTaxonomy(isCategory ? listAdminCategories : listAdminBrands, { sort: 'name,asc', signal }),
    retry: false,
  });

  const allItems = listQuery.data?.items || [];
  const taxonomyVersion = listQuery.data?.taxonomyVersion ?? '0';

  const rows = isCategory
    ? buildCategoryRows(allItems, q)
    : allItems.filter((b) => !q || `${b.name} ${b.code}`.toLowerCase().includes(q.toLowerCase()));

  const page = Math.min(requestedPage, Math.max(1, Math.ceil(rows.length / size)));
  const pagedRows = rows.slice((page - 1) * size, page * size);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = draft.name.trim();
      if (!trimmedName) throw new Error(`Vui lòng nhập tên ${noun}.`);

      if (isCategory) {
        const draftTaxVersion = draft.taxonomyVersion ?? taxonomyVersion;
        if (draft.id) {
          const payload = {
            expectedVersion: draft.version,
            expectedTaxonomyVersion: draftTaxVersion,
          };
          if (trimmedName !== draft.originalName) payload.name = trimmedName;
          const nextParent = draft.parentCategoryId || null;
          if (nextParent !== (draft.originalParentId || null)) payload.parentCategoryId = nextParent;
          if (!('name' in payload) && !('parentCategoryId' in payload)) {
            throw new Error('Chưa có thay đổi nào để lưu.');
          }
          return updateAdminCategory(draft.id, payload);
        }
        return createAdminCategory({
          expectedTaxonomyVersion: draftTaxVersion,
          name: trimmedName,
          parentCategoryId: draft.parentCategoryId || null,
        });
      }

      if (draft.id) {
        if (trimmedName === draft.originalName) throw new Error('Chưa có thay đổi nào để lưu.');
        return updateAdminBrand(draft.id, { expectedVersion: draft.version, name: trimmedName });
      }
      const code = draft.code.trim();
      if (!BRAND_CODE_REGEX.test(code)) {
        throw new Error('Mã thương hiệu chỉ gồm chữ thường a-z, số 0-9 và dấu gạch nối (vd: apple, samsung-mobile).');
      }
      return createAdminBrand({ code, name: trimmedName });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin', kind] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      setServerSyncNotice(null);
      setPendingConflict(null);
      setConflictChoices({});
      setReloadError(null);
      if (isCategory) {
        const saved = res.category;
        queryClient.setQueryData(['admin', kind, 'all', generation], (prev) => {
          if (!prev) return prev;
          const exists = prev.items.some((c) => c.id === saved.id);
          return {
            ...prev,
            taxonomyVersion: res.taxonomyVersion ?? prev.taxonomyVersion,
            items: exists
              ? prev.items.map((c) => (c.id === saved.id ? saved : c))
              : [...prev.items, saved],
          };
        });
        const bindingsMsg = res.affectedBindings?.length
          ? ` (${res.affectedBindings.length} ràng buộc thông số bị ảnh hưởng)`
          : '';
        notify(`Đã lưu danh mục "${saved.name}".${bindingsMsg}`);
        setDraft({
          id: saved.id,
          name: saved.name,
          originalName: saved.name,
          parentCategoryId: saved.parentCategoryId || '',
          originalParentId: saved.parentCategoryId || '',
          version: saved.version,
          taxonomyVersion: res.taxonomyVersion ?? taxonomyVersion,
        });
      } else {
        notify(`Đã lưu thương hiệu "${res.name}".`);
        setDraft({
          id: res.id,
          code: res.code,
          name: res.name,
          originalName: res.name,
          version: res.version,
        });
      }
      setValidationError('');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (isCategory) {
        return deleteAdminCategory(draft.id, {
          expectedVersion: draft.version,
          expectedTaxonomyVersion: draft.taxonomyVersion ?? taxonomyVersion,
        });
      }
      return deleteAdminBrand(draft.id, { expectedVersion: draft.version });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', kind] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      notify(`Đã xóa ${noun} "${draft.name}".`);
      setConfirmDelete(false);
      setDraft(null);
      setServerSyncNotice(null);
      setPendingConflict(null);
      setConflictChoices({});
      setReloadError(null);
      setValidationError('');
    },
  });

  const reloadConflictKeepingDraft = async () => {
    const active = draftRef.current;
    if (!active || isReloading) return;
    const targetId = active.id || '';
    const targetVersion = active.version ?? '0';
    const seq = ++reloadSeqRef.current;

    saveMutation.reset();
    deleteMutation.reset();
    setReloadError(null);
    setIsReloading(true);

    let res;
    try {
      res = await listQuery.refetch();
    } finally {
      setIsReloading(false);
    }

    if (seq !== reloadSeqRef.current) return;
    if (res.error || !res.data) {
      setReloadError(res.error || new Error('Không thể tải lại dữ liệu từ máy chủ.'));
      return;
    }

    const currentDraft = draftRef.current;
    if (!currentDraft || (currentDraft.id || '') !== targetId || (currentDraft.version ?? '0') !== targetVersion) {
      return;
    }

    const latestItems = res.data.items || [];
    const latestTaxVersion = res.data.taxonomyVersion ?? taxonomyVersion;
    if (!targetId) {
      if (isCategory) {
        setDraft((prev) => (prev && !prev.id ? { ...prev, taxonomyVersion: latestTaxVersion } : prev));
      }
      setServerSyncNotice({
        missing: false,
        message: `Đã tải lại phiên bản phân loại mới nhất${isCategory ? ` (Taxonomy v${res.data.taxonomyVersion ?? '—'})` : ''}. Bạn có thể kiểm tra và lưu tiếp bản nháp.`,
      });
      return;
    }

    const latest = latestItems.find((item) => item.id === targetId);
    if (!latest) {
      setConfirmDelete(false);
      setPendingConflict(null);
      setServerSyncNotice({
        missing: true,
        message: `${isCategory ? 'Danh mục' : 'Thương hiệu'} này đã bị xóa trên máy chủ.`,
      });
      return;
    }

    const mergeFields = isCategory ? CATEGORY_MERGE_FIELDS : BRAND_MERGE_FIELDS;
    const baseSnap = isCategory
      ? { name: currentDraft.originalName, parentCategoryId: currentDraft.originalParentId || '' }
      : { name: currentDraft.originalName };
    const localSnap = isCategory
      ? { name: currentDraft.name, parentCategoryId: currentDraft.parentCategoryId || '' }
      : { name: currentDraft.name };
    const serverSnap = isCategory
      ? { name: latest.name, parentCategoryId: latest.parentCategoryId || '' }
      : { name: latest.name };

    const recon = reconcileThreeWay(baseSnap, localSnap, serverSnap, mergeFields);
    if (!recon.hasConflicts) {
      const merged = applyThreeWayMerge(baseSnap, localSnap, serverSnap, mergeFields, {});
      setPendingConflict(null);
      setConflictChoices({});
      setDraft((prev) => {
        if (!prev || prev.id !== targetId || prev.version !== targetVersion) return prev;
        return isCategory
          ? {
              ...prev,
              name: merged.name,
              parentCategoryId: merged.parentCategoryId,
              originalName: latest.name,
              originalParentId: latest.parentCategoryId || '',
              version: latest.version,
              taxonomyVersion: latestTaxVersion,
            }
          : {
              ...prev,
              name: merged.name,
              originalName: latest.name,
              version: latest.version,
            };
      });
      setServerSyncNotice({
        missing: false,
        latest,
        message:
          recon.autoMerged.length > 0
            ? `Đã tải lại v${latest.version}, tự động cập nhật ${recon.autoMerged.map((m) => m.label).join(', ')} theo máy chủ và giữ nguyên phần bạn đã chỉnh sửa.`
            : `Đã tải lại dữ liệu máy chủ (v${latest.version}: "${latest.name}") và giữ nguyên thay đổi bạn đang nhập.`,
      });
      return;
    }

    setConflictChoices({});
    setServerSyncNotice(null);
    setConfirmDelete(false);
    setPendingConflict({
      targetId,
      targetVersion,
      taxonomyVersion: res.data.taxonomyVersion ?? '',
      latest,
      baseSnap,
      localSnap,
      serverSnap,
      mergeFields,
      recon,
      itemsSnapshot: latestItems,
    });
  };

  const taxRecon = computeTaxonomyReconciliation({
    pendingConflict,
    currentDraft: draft,
    isCategory,
    conflictChoices,
    mergeFields: pendingConflict?.mergeFields,
    liveItems: listQuery.data?.items,
    liveTaxonomyVersion: listQuery.data?.taxonomyVersion,
  });

  const applyResolvedConflict = () => {
    if (!pendingConflict || !taxRecon || !taxRecon.canApply || !taxRecon.latest || taxRecon.missingOnServer) {
      return;
    }
    const { targetId, targetVersion, baseSnap, mergeFields } = pendingConflict;
    const { latest, serverSnap } = taxRecon;
    const merged = applyThreeWayMerge(
      baseSnap,
      taxRecon.liveLocalSnap,
      serverSnap,
      mergeFields,
      taxRecon.bound.choices,
    );
    setDraft((prev) => {
      if (!prev || prev.id !== targetId || prev.version !== targetVersion) return prev;
      return isCategory
        ? {
            ...prev,
            name: merged.name,
            parentCategoryId: merged.parentCategoryId,
            originalName: latest.name,
            originalParentId: latest.parentCategoryId || '',
            version: latest.version,
            taxonomyVersion: taxRecon.taxonomyVersion || taxonomyVersion,
          }
        : {
            ...prev,
            name: merged.name,
            originalName: latest.name,
            version: latest.version,
          };
    });
    setPendingConflict(null);
    setConflictChoices({});
    setServerSyncNotice({
      missing: false,
      latest,
      message: `Đã hợp nhất theo lựa chọn của bạn trên phiên bản v${latest.version}.`,
    });
  };

  const selectItem = (item) => {
    if (isReloading || saveMutation.isPending || deleteMutation.isPending) return;
    reloadSeqRef.current += 1;
    setValidationError('');
    setServerSyncNotice(null);
    setPendingConflict(null);
    setConflictChoices({});
    setReloadError(null);
    saveMutation.reset();
    deleteMutation.reset();
    if (isCategory) {
      setDraft({
        id: item.id,
        name: item.name,
        originalName: item.name,
        parentCategoryId: item.parentCategoryId || '',
        originalParentId: item.parentCategoryId || '',
        version: item.version,
        taxonomyVersion,
      });
    } else {
      setDraft({
        id: item.id,
        code: item.code,
        name: item.name,
        originalName: item.name,
        version: item.version,
      });
    }
  };

  const startNew = () => {
    if (isReloading || saveMutation.isPending || deleteMutation.isPending) return;
    if (isCategory && (listQuery.isPending || !listQuery.data)) return;
    reloadSeqRef.current += 1;
    setValidationError('');
    setServerSyncNotice(null);
    setPendingConflict(null);
    setConflictChoices({});
    setReloadError(null);
    saveMutation.reset();
    deleteMutation.reset();
    setDraft(
      isCategory
        ? {
            id: '',
            name: '',
            originalName: '',
            parentCategoryId: '',
            originalParentId: '',
            version: '0',
            taxonomyVersion,
          }
        : { id: '', code: '', name: '', originalName: '', version: '0' },
    );
  };

  const formatTaxonomyConflictValue = (key, val) => {
    if (key === 'parentCategoryId') {
      if (!val) return 'Danh mục gốc';
      return (
        allItems.find((c) => c.id === val)?.name ||
        pendingConflict?.itemsSnapshot?.find((c) => c.id === val)?.name ||
        val
      );
    }
    return val || '(Trống)';
  };

  const isMutating = saveMutation.isPending || deleteMutation.isPending || isReloading;
  const hasPageError = invalidPage || invalidOffset;

  return (
    <>
      <PageHeading title={`Quản lý ${noun}`}>
        <Button
          size="compact"
          disabled={isMutating || (isCategory && (listQuery.isPending || !listQuery.data))}
          onClick={startNew}
        >
          Thêm {noun}
        </Button>
      </PageHeading>

      <div className="admin-split">
        <Panel
          title={isCategory ? 'Cây danh mục' : 'Danh sách thương hiệu'}
          description={`${allItems.length} ${noun}${isCategory ? ` · Taxonomy v${taxonomyVersion}` : ''}`}
        >
          <div className="admin-toolbar">
            <input
              className="admin-search-input"
              aria-label={`Tìm ${noun}`}
              placeholder={`Tìm ${noun}…`}
              value={q}
              onChange={(e) => update('q', e.target.value)}
            />
          </div>

          {hasPageError && (
            <Alert>
              Số trang không hợp lệ hoặc vượt giới hạn.{' '}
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

          {!hasPageError && !listQuery.error && (
            listQuery.isPending ? (
              <div className="admin-loading" role="status">Đang tải…</div>
            ) : rows.length === 0 ? (
              <Empty title={`Chưa có ${noun}`} description="Thử từ khóa khác hoặc tạo bản ghi mới.">
                {q && <Button size="compact" emphasis="outline" onClick={clear}>Xóa bộ lọc</Button>}
              </Empty>
            ) : (
              <>
                <AdminTable
                  label={`Danh sách ${noun}`}
                  columns={[
                    { label: `Tên ${noun}` },
                    ...(!isCategory ? [{ label: 'Mã (code)' }] : []),
                    { label: 'Phiên bản' },
                    { label: 'Thao tác' },
                  ]}
                >
                  {pagedRows.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div
                          className="admin-taxonomy-name"
                          style={isCategory ? { paddingInlineStart: `${(item.depth || 0) * 18}px` } : undefined}
                        >
                          <button
                            type="button"
                            className="admin-text-link"
                            disabled={isMutating}
                            onClick={() => selectItem(item)}
                          >
                            {item.name}
                          </button>
                        </div>
                      </td>
                      {!isCategory && <td><Badge>{item.code}</Badge></td>}
                      <td>v{item.version}</td>
                      <td>
                        <button
                          type="button"
                          className="admin-text-link"
                          disabled={isMutating}
                          onClick={() => selectItem(item)}
                        >
                          Chỉnh sửa
                        </button>
                      </td>
                    </tr>
                  ))}
                </AdminTable>

                <Pagination
                  count={rows.length}
                  page={page}
                  size={size}
                  onPage={(n) => update('page', n)}
                  onSize={(n) => update('size', n)}
                />
              </>
            )
          )}
        </Panel>

        <Panel title={draft ? `${draft.id ? 'Chỉnh sửa' : 'Thêm'} ${noun}` : `Chi tiết ${noun}`}>
          {!draft ? (
            <p className="admin-helper">Chọn một {noun} từ danh sách hoặc nhấn “Thêm {noun}”.</p>
          ) : (
            <form
              className="admin-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (isMutating || pendingConflict) return;
                setValidationError('');
                if (!draft.name.trim()) {
                  setValidationError(`Vui lòng nhập tên ${noun}.`);
                  return;
                }
                if (!isCategory && !draft.id && !BRAND_CODE_REGEX.test(draft.code.trim())) {
                  setValidationError('Mã thương hiệu chỉ gồm chữ thường a-z, số 0-9 và dấu gạch nối.');
                  return;
                }
                saveMutation.mutate();
              }}
              noValidate
            >
              {reloadError && (
                <AdminErrorAlert error={reloadError} onRetry={reloadConflictKeepingDraft} />
              )}

              {pendingConflict && taxRecon && (
                <Alert>
                  {taxRecon.missingOnServer ? (
                    <div>
                      <strong>
                        {isCategory ? 'Danh mục' : 'Thương hiệu'} này đã bị xóa trên máy chủ.
                      </strong>
                      <div className="admin-actions" style={{ marginTop: 8 }}>
                        <Button
                          type="button"
                          size="compact"
                          emphasis="outline"
                          onClick={() => {
                            setPendingConflict(null);
                            setConflictChoices({});
                            setDraft(null);
                          }}
                        >
                          Đóng bản nháp
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <strong>
                        Xung đột dữ liệu với phiên bản máy chủ v{taxRecon.latest.version}.
                      </strong>
                      <p style={{ margin: '4px 0' }}>
                        Các trường biểu mẫu tạm thời được khóa trong lúc xử lý xung đột — hãy chọn giá trị giữ lại hoặc tải dữ liệu máy chủ.
                      </p>
                      {taxRecon.recon.autoMerged.length > 0 && (
                        <p style={{ margin: '4px 0' }}>
                          Trường chưa sửa sẽ tự cập nhật theo máy chủ:{' '}
                          {taxRecon.recon.autoMerged.map((m) => m.label).join(', ')}.
                        </p>
                      )}
                      {taxRecon.recon.hasConflicts && (
                        <div style={{ margin: '8px 0' }}>
                          {taxRecon.recon.conflicts.map((c) => (
                            <div key={c.key} style={{ marginBottom: 8 }}>
                              <strong>{c.label}:</strong>
                              <div className="admin-actions" style={{ marginTop: 4 }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <input
                                    type="radio"
                                    name={`tax-conflict-${taxRecon.revisionKey}-${c.key}`}
                                    checked={
                                      getBoundConflictChoice(conflictChoices, taxRecon.revisionKey, c) === 'local'
                                    }
                                    onChange={() =>
                                      setConflictChoices((prev) =>
                                        setBoundConflictChoice(prev, taxRecon.revisionKey, c, 'local'),
                                      )
                                    }
                                  />
                                  <span>Bản nháp: {formatTaxonomyConflictValue(c.key, c.local)}</span>
                                </label>
                                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <input
                                    type="radio"
                                    name={`tax-conflict-${taxRecon.revisionKey}-${c.key}`}
                                    checked={
                                      getBoundConflictChoice(conflictChoices, taxRecon.revisionKey, c) === 'server'
                                    }
                                    onChange={() =>
                                      setConflictChoices((prev) =>
                                        setBoundConflictChoice(prev, taxRecon.revisionKey, c, 'server'),
                                      )
                                    }
                                  />
                                  <span>Máy chủ: {formatTaxonomyConflictValue(c.key, c.server)}</span>
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="admin-actions">
                        <Button
                          type="button"
                          size="compact"
                          disabled={isMutating || !taxRecon.canApply}
                          onClick={applyResolvedConflict}
                        >
                          {taxRecon.recon.hasConflicts
                            ? `Áp dụng lựa chọn & cập nhật v${taxRecon.latest.version}`
                            : `Giữ bản nháp & cập nhật v${taxRecon.latest.version}`}
                        </Button>
                        <Button
                          type="button"
                          size="compact"
                          emphasis="outline"
                          disabled={isMutating}
                          onClick={reloadConflictKeepingDraft}
                        >
                          {isReloading ? 'Đang tải lại…' : 'Tải lại từ máy chủ'}
                        </Button>
                        <Button
                          type="button"
                          size="compact"
                          emphasis="outline"
                          disabled={isMutating}
                          onClick={() => selectItem(taxRecon.latest)}
                        >
                          Dùng dữ liệu máy chủ
                        </Button>
                      </div>
                    </div>
                  )}
                </Alert>
              )}

              {serverSyncNotice && (
                <Alert>
                  <div>
                    <span>{serverSyncNotice.message}</span>
                    {serverSyncNotice.latest && (
                      <div className="admin-actions" style={{ marginTop: 8 }}>
                        <Button
                          type="button"
                          size="compact"
                          emphasis="outline"
                          onClick={() => selectItem(serverSyncNotice.latest)}
                        >
                          Dùng dữ liệu máy chủ
                        </Button>
                      </div>
                    )}
                    {serverSyncNotice.missing && (
                      <div className="admin-actions" style={{ marginTop: 8 }}>
                        <Button
                          type="button"
                          size="compact"
                          emphasis="outline"
                          onClick={() => {
                            setServerSyncNotice(null);
                            setDraft(null);
                          }}
                        >
                          Đóng bản nháp
                        </Button>
                      </div>
                    )}
                  </div>
                </Alert>
              )}

              {!isCategory && (
                <FormField
                  label="Mã thương hiệu (code) *"
                  value={draft.code}
                  disabled={Boolean(draft.id) || isMutating || Boolean(pendingConflict)}
                  hint={draft.id ? 'Mã thương hiệu không thể sửa sau khi tạo.' : 'Ví dụ: apple, sony-audio'}
                  onChange={(e) => setDraft((prev) => ({ ...prev, code: e.target.value }))}
                  required
                />
              )}

              <FormField
                label={`Tên ${noun} *`}
                value={draft.name}
                disabled={isMutating || Boolean(pendingConflict)}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                required
              />

              {isCategory && (() => {
                const blockedIds = new Set();
                if (draft.id) {
                  blockedIds.add(draft.id);
                  const queue = [draft.id];
                  while (queue.length > 0) {
                    const parentId = queue.shift();
                    for (const item of allItems) {
                      if (item.parentCategoryId === parentId && !blockedIds.has(item.id)) {
                        blockedIds.add(item.id);
                        queue.push(item.id);
                      }
                    }
                  }
                }
                return (
                  <FormField
                    as="select"
                    label="Danh mục cha"
                    value={draft.parentCategoryId}
                    disabled={isMutating || Boolean(pendingConflict)}
                    onChange={(e) => setDraft((prev) => ({ ...prev, parentCategoryId: e.target.value }))}
                  >
                    <option value="">Không có — Danh mục gốc</option>
                    {allItems
                      .filter((c) => !blockedIds.has(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                  </FormField>
                );
              })()}

              {validationError && <AdminErrorAlert error={validationError} />}
              {saveMutation.error && (
                <AdminErrorAlert
                  error={saveMutation.error}
                  onReload={reloadConflictKeepingDraft}
                />
              )}

              <div className="admin-actions">
                <Button
                  type="button"
                  size="compact"
                  emphasis="outline"
                  disabled={isMutating}
                  onClick={() => {
                    setServerSyncNotice(null);
                    setPendingConflict(null);
                    setConflictChoices({});
                    setReloadError(null);
                    setDraft(null);
                  }}
                >
                  Đóng
                </Button>
                <Button
                  type="submit"
                  size="compact"
                  disabled={isMutating || Boolean(pendingConflict) || Boolean(serverSyncNotice?.missing)}
                >
                  {saveMutation.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
                </Button>
                {draft.id && (
                  <Button
                    type="button"
                    size="compact"
                    intent="danger"
                    disabled={isMutating || Boolean(pendingConflict) || Boolean(serverSyncNotice?.missing)}
                    onClick={() => {
                      deleteMutation.reset();
                      setConfirmDelete(true);
                    }}
                  >
                    Xóa
                  </Button>
                )}
              </div>
            </form>
          )}
        </Panel>
      </div>

      <Dialog
        open={confirmDelete}
        title={`Xóa ${noun}?`}
        dismissible={!deleteMutation.isPending && !isReloading}
        onClose={() => {
          if (deleteMutation.isPending || isReloading) return;
          deleteMutation.reset();
          setConfirmDelete(false);
        }}
      >
        <p>
          Xác nhận xóa {noun} <strong>{draft?.name}</strong>? Thao tác này sẽ bị từ chối (409) nếu vẫn còn sản phẩm hoặc danh mục con liên kết.
        </p>
        {reloadError && <AdminErrorAlert error={reloadError} onRetry={reloadConflictKeepingDraft} />}
        {serverSyncNotice && <Alert>{serverSyncNotice.message}</Alert>}
        {deleteMutation.error && (
          <AdminErrorAlert
            error={deleteMutation.error}
            onReload={reloadConflictKeepingDraft}
          />
        )}
        <div className="admin-dialog-actions">
          <Button
            type="button"
            size="compact"
            emphasis="outline"
            disabled={deleteMutation.isPending || isReloading}
            onClick={() => {
              deleteMutation.reset();
              setConfirmDelete(false);
            }}
          >
            Hủy
          </Button>
          <Button
            type="button"
            size="compact"
            intent="danger"
            disabled={
              deleteMutation.isPending ||
              isReloading ||
              Boolean(pendingConflict) ||
              Boolean(serverSyncNotice?.missing)
            }
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? 'Đang xóa…' : `Xóa ${noun}`}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
