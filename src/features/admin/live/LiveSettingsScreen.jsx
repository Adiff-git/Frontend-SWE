import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import Button from '../../../components/Button';
import FormField from '../../../components/FormField';
import { listAdminProducts } from '../../../api/adminCatalog';
import {
  getAdminStoreSettings,
  listAdminStoreSettingsRevisions,
  replaceAdminStoreSettings,
  uploadAdminBannerImage,
} from '../../../api/adminStoreSettings';
import useAuth from '../../../hooks/useAuth';
import { PUBLIC_STORE_QUERY_KEY } from '../../../hooks/useStoreInfo';
import {
  applyThreeWayMerge,
  canonicalJson,
  formatDateTime,
  getBoundConflictChoice,
  isoToLocalDatetimeInput,
  money,
  reconcileThreeWay,
  resolveBoundConflictChoices,
  resolveBannerInstant,
  setBoundConflictChoice,
  validateStoreSettingsDraft,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const MAX_BRANCHES = 20;
const MAX_BANNERS = 10;
const MAX_FEATURED = 12;

const SETTINGS_MERGE_FIELDS = [
  { key: 'storeName', label: 'Tên cửa hàng' },
  { key: 'storeHotline', label: 'Hotline liên hệ' },
  { key: 'storeEmail', label: 'Email liên hệ' },
  { key: 'shippingFee', label: 'Phí vận chuyển' },
  {
    key: 'paymentMethods',
    label: 'Phương thức thanh toán',
    equals: (a, b) => canonicalJson(a) === canonicalJson(b),
  },
  {
    key: 'branches',
    label: 'Danh sách chi nhánh',
    equals: (a, b) => canonicalJson(a) === canonicalJson(b),
  },
  {
    key: 'banners',
    label: 'Danh sách banner',
    equals: (a, b) => canonicalJson(a) === canonicalJson(b),
  },
  {
    key: 'featuredProductIds',
    label: 'Sản phẩm nổi bật',
    equals: (a, b) => canonicalJson(a) === canonicalJson(b),
  },
];

function toDraft(settings) {
  return {
    store: {
      name: settings?.store?.name || '',
      hotline: settings?.store?.hotline || '',
      email: settings?.store?.email || '',
    },
    shippingFeeInput:
      settings?.shippingFee !== undefined && settings?.shippingFee !== null
        ? String(settings.shippingFee)
        : '',
    hasShippingFee: settings?.shippingFee !== undefined && settings?.shippingFee !== null,
    paymentMethods: Array.isArray(settings?.paymentMethods)
      ? settings.paymentMethods.map((pm) => ({
          code: pm.code || '',
          name: pm.name || pm.code || '',
          enabled: Boolean(pm.enabled),
          integrationAvailable: pm.integrationAvailable !== false,
        }))
      : null,
    branches: (settings?.branches || []).map((b) => ({
      key: crypto.randomUUID(),
      name: b.name || '',
      address: b.address || '',
      phone: b.phone || '',
      openingHours: b.openingHours || '',
      active: Boolean(b.active),
    })),
    banners: (settings?.banners || []).map((b) => {
      const startsAtInput = isoToLocalDatetimeInput(b.startsAt);
      const endsAtInput = isoToLocalDatetimeInput(b.endsAt);
      return {
        key: crypto.randomUUID(),
        imageId: b.imageId || '',
        imageUrl: b.imageUrl || '',
        title: b.title || '',
        subtitle: b.subtitle || '',
        linkPath: b.linkPath || '',
        active: Boolean(b.active),
        startsAtInput,
        endsAtInput,
        initialStartsAtInput: startsAtInput,
        initialEndsAtInput: endsAtInput,
        initialStartsAt: b.startsAt || null,
        initialEndsAt: b.endsAt || null,
      };
    }),
    featuredProductIds: [...(settings?.featuredProductIds || [])],
  };
}

function buildPreparedPayload(draft, expectedVersion) {
  const payload = {
    expectedVersion,
    store: {
      name: draft.store.name,
      hotline: draft.store.hotline,
      email: draft.store.email,
    },
    branches: draft.branches.map((b) => ({
      name: b.name,
      address: b.address,
      phone: b.phone,
      openingHours: b.openingHours,
      active: b.active,
    })),
    banners: draft.banners.map((b) => ({
      imageId: b.imageId,
      title: b.title,
      subtitle: b.subtitle,
      linkPath: b.linkPath,
      active: b.active,
      startsAtInput: b.startsAtInput,
      endsAtInput: b.endsAtInput,
      startsAt: resolveBannerInstant(b.startsAtInput, b.initialStartsAtInput, b.initialStartsAt),
      endsAt: resolveBannerInstant(b.endsAtInput, b.initialEndsAtInput, b.initialEndsAt),
    })),
    featuredProductIds: [...draft.featuredProductIds],
  };
  if (draft.hasShippingFee || draft.shippingFeeInput.trim() !== '') {
    payload.shippingFee = draft.shippingFeeInput.trim();
  }
  if (Array.isArray(draft.paymentMethods)) {
    payload.paymentMethods = draft.paymentMethods.map((pm) => ({
      code: pm.code,
      enabled: Boolean(pm.enabled),
      integrationAvailable: pm.integrationAvailable,
    }));
  }
  return payload;
}

function settingsMergeSnapshot(prepared) {
  return {
    storeName: String(prepared?.store?.name ?? ''),
    storeHotline: String(prepared?.store?.hotline ?? ''),
    storeEmail: String(prepared?.store?.email ?? ''),
    shippingFee:
      prepared?.shippingFee !== undefined && prepared?.shippingFee !== null
        ? String(prepared.shippingFee).trim()
        : null,
    paymentMethods: Array.isArray(prepared?.paymentMethods)
      ? prepared.paymentMethods.map((pm) => ({
          code: String(pm.code ?? '').trim().toUpperCase(),
          enabled: Boolean(pm.enabled),
        }))
      : null,
    branches: (prepared?.branches || []).map((b) => ({
      name: String(b.name ?? ''),
      address: String(b.address ?? ''),
      phone: String(b.phone ?? ''),
      openingHours: String(b.openingHours ?? ''),
      active: Boolean(b.active),
    })),
    banners: (prepared?.banners || []).map((b) => ({
      imageId: String(b.imageId ?? ''),
      title: String(b.title ?? ''),
      subtitle: String(b.subtitle ?? ''),
      linkPath: String(b.linkPath ?? ''),
      active: Boolean(b.active),
      startsAt: b.startsAt || null,
      endsAt: b.endsAt || null,
    })),
    featuredProductIds: [...(prepared?.featuredProductIds || [])],
  };
}

function formatSettingsConflictValue(key, val) {
  if (key === 'shippingFee') return val != null && val !== '' ? money(val) : '(Mặc định)';
  if (key === 'paymentMethods') {
    if (!Array.isArray(val)) return '(Không có)';
    return val.map((pm) => `${pm.code}: ${pm.enabled ? 'Bật' : 'Tắt'}`).join(', ');
  }
  if (key === 'branches') return `${(val || []).length} chi nhánh`;
  if (key === 'banners') return `${(val || []).length} banner`;
  if (key === 'featuredProductIds') return `${(val || []).length} sản phẩm`;
  return val ? String(val) : '(Trống)';
}

function moveItem(list, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function StoreRevisionsTab({ active }) {
  const { generation } = useAuth();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const revisionsQuery = useQuery({
    queryKey: ['admin', 'store-settings', 'revisions', generation, page, size],
    queryFn: ({ signal }) =>
      listAdminStoreSettingsRevisions({ page: page - 1, size }, { signal }),
    enabled: active,
    retry: false,
  });

  const data = revisionsQuery.data;
  const rows = data?.items || [];
  const totalElements = data?.totalElements ?? 0;

  return (
    <Panel
      title="Lịch sử thay đổi cấu hình"
      description="Các phiên bản cấu hình cửa hàng đã lưu gần nhất."
      actions={
        <Button
          size="compact"
          emphasis="outline"
          onClick={() => revisionsQuery.refetch()}
          disabled={revisionsQuery.isFetching}
        >
          {revisionsQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
      }
    >
      {revisionsQuery.error && (
        <AdminErrorAlert
          error={revisionsQuery.error}
          onReload={() => revisionsQuery.refetch()}
          onRetry={() => revisionsQuery.refetch()}
        />
      )}

      {!revisionsQuery.error && (
        revisionsQuery.isPending ? (
          <div className="admin-loading" role="status">Đang tải lịch sử cấu hình…</div>
        ) : rows.length === 0 ? (
          <Empty
            title="Chưa có lịch sử chỉnh sửa"
            description="Lịch sử phiên bản sẽ xuất hiện sau khi cấu hình được lưu."
          />
        ) : (
          <AdminTable
            label="Lịch sử phiên bản cấu hình"
            columns={[
              { label: 'Phiên bản' },
              { label: 'Thời gian' },
              { label: 'Quản trị viên' },
              { label: 'Tóm tắt cấu hình' },
            ]}
          >
            {rows.map((rev) => {
              const snap = rev.snapshot || {};
              const storeName = snap.store?.name || '—';
              const branchCount = Array.isArray(snap.branches) ? snap.branches.length : 0;
              const bannerCount = Array.isArray(snap.banners) ? snap.banners.length : 0;
              const featuredCount = Array.isArray(snap.featuredProductIds)
                ? snap.featuredProductIds.length
                : 0;
              return (
                <tr key={`${rev.version}-${rev.changedAt}`}>
                  <td>
                    <Badge tone="brand">v{rev.version}</Badge>
                  </td>
                  <td>{formatDateTime(rev.changedAt)}</td>
                  <td>#{rev.actorUserId}</td>
                  <td>
                    <strong>{storeName}</strong>
                    <small className="admin-block-muted">
                      {branchCount} chi nhánh · {bannerCount} banner · {featuredCount} sản phẩm nổi bật
                      {snap.shippingFee != null ? ` · Phí ship ${money(snap.shippingFee)}` : ''}
                      {Array.isArray(snap.paymentMethods)
                        ? ` · TT: ${snap.paymentMethods.filter((pm) => pm.enabled).map((pm) => pm.code).join(', ') || '—'}`
                        : ''}
                    </small>
                  </td>
                </tr>
              );
            })}
          </AdminTable>
        )
      )}

      {!revisionsQuery.error && (totalElements > 0 || page > 1) && (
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
    </Panel>
  );
}

function StoreSettingsEditor({
  initialSettings,
  reloadError,
  reloading,
  onReloadLatest,
  onClearReloadError,
}) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const queryClient = useQueryClient();

  const [savedSettings, setSavedSettings] = useState(initialSettings);
  const [lastPropVersion, setLastPropVersion] = useState(String(initialSettings.version));
  const [draft, setDraft] = useState(() => toDraft(initialSettings));
  const [baselineComparable, setBaselineComparable] = useState(() =>
    canonicalJson(settingsMergeSnapshot(buildPreparedPayload(toDraft(initialSettings), initialSettings.version))),
  );
  const [serverCandidate, setServerCandidate] = useState(null);
  const [conflictChoices, setConflictChoices] = useState({});
  const [tab, setTab] = useState('store');
  const [validationErrors, setValidationErrors] = useState([]);
  const [uploadingKey, setUploadingKey] = useState(null);
  const [uploadErrors, setUploadErrors] = useState({});

  const activeBannerKeysRef = useRef(new Set());
  const editEpochRef = useRef(0);
  const draftRef = useRef(draft);
  const baselineRef = useRef(baselineComparable);
  const savedSettingsRef = useRef(savedSettings);

  useEffect(() => {
    activeBannerKeysRef.current = new Set(draft.banners.map((b) => b.key));
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    baselineRef.current = baselineComparable;
    savedSettingsRef.current = savedSettings;
  }, [baselineComparable, savedSettings]);

  const [knownProducts, setKnownProducts] = useState(() => {
    const map = {};
    (initialSettings.featuredProducts || []).forEach((item) => {
      if (item?.id) map[item.id] = item;
    });
    return map;
  });

  const [productSearchInput, setProductSearchInput] = useState('');
  const [productQueryText, setProductQueryText] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [productPageSize, setProductPageSize] = useState(10);
  const debounceRef = useRef(null);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  const productsQuery = useQuery({
    queryKey: ['admin', 'store-settings', 'featured-picker', generation, productPage, productPageSize, productQueryText],
    queryFn: ({ signal }) =>
      listAdminProducts(
        {
          page: productPage - 1,
          size: productPageSize,
          status: 'PUBLISHED',
          q: productQueryText,
          sort: 'name,asc',
        },
        { signal },
      ),
    enabled: tab === 'featured',
    retry: false,
  });

  const mergeKnownProducts = (settings) => {
    setKnownProducts((prev) => {
      const next = { ...prev };
      (settings?.featuredProducts || []).forEach((item) => {
        if (item?.id) next[item.id] = item;
      });
      return next;
    });
  };

  const applyServerSettings = (nextSettings) => {
    const nextDraft = toDraft(nextSettings);
    setSavedSettings(nextSettings);
    setDraft(nextDraft);
    setBaselineComparable(
      canonicalJson(settingsMergeSnapshot(buildPreparedPayload(nextDraft, nextSettings.version))),
    );
    setServerCandidate(null);
    setConflictChoices({});
    setValidationErrors([]);
    setUploadErrors({});
    mergeKnownProducts(nextSettings);
  };

  const saveMutation = useMutation({
    mutationFn: (payload) => replaceAdminStoreSettings(payload),
    onSuccess: (saved) => {
      const queryKey = ['admin', 'store-settings', 'current', generation];
      void queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, saved);
      queryClient.invalidateQueries({ queryKey: ['admin', 'store-settings', 'revisions'] });
      queryClient.invalidateQueries({ queryKey: PUBLIC_STORE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['store'] });
      queryClient.invalidateQueries({ queryKey: ['storefrontHomepage'] });
      applyServerSettings(saved);
      notify(`Đã lưu cài đặt cửa hàng (v${saved.version}).`);
    },
  });

  const isSaving = saveMutation.isPending;
  const isUploading = Boolean(uploadingKey);
  const isLocked = isSaving || reloading;
  const currentComparable = canonicalJson(
    settingsMergeSnapshot(buildPreparedPayload(draft, savedSettings.version)),
  );
  const isDirty = currentComparable !== baselineComparable;

  // Sync background React Query refetches when returning to /admin/settings.
  const incomingPropVersion = String(initialSettings.version);
  if (incomingPropVersion !== lastPropVersion && !isSaving && !isUploading && !reloading) {
    setLastPropVersion(incomingPropVersion);
    if (BigInt(incomingPropVersion) > BigInt(savedSettings.version)) {
      if (!isDirty && !serverCandidate) {
        const nextDraft = toDraft(initialSettings);
        setSavedSettings(initialSettings);
        setDraft(nextDraft);
        setBaselineComparable(
          canonicalJson(settingsMergeSnapshot(buildPreparedPayload(nextDraft, initialSettings.version))),
        );
        setConflictChoices({});
        setValidationErrors([]);
        setUploadErrors({});
        setKnownProducts((prev) => {
          const next = { ...prev };
          (initialSettings?.featuredProducts || []).forEach((item) => {
            if (item?.id) next[item.id] = item;
          });
          return next;
        });
      } else {
        setServerCandidate(initialSettings);
        setConflictChoices({});
      }
    }
  }

  const baseMergeSnap = serverCandidate
    ? settingsMergeSnapshot(buildPreparedPayload(toDraft(savedSettings), savedSettings.version))
    : null;
  const localMergeSnap = serverCandidate
    ? settingsMergeSnapshot(buildPreparedPayload(draft, savedSettings.version))
    : null;
  const serverMergeSnap = serverCandidate
    ? settingsMergeSnapshot(buildPreparedPayload(toDraft(serverCandidate), serverCandidate.version))
    : null;
  const recon = serverCandidate
    ? reconcileThreeWay(baseMergeSnap, localMergeSnap, serverMergeSnap, SETTINGS_MERGE_FIELDS)
    : null;
  const conflictRevisionKey = serverCandidate ? String(serverCandidate.version) : '';
  const boundChoices = recon
    ? resolveBoundConflictChoices(conflictChoices, conflictRevisionKey, recon.conflicts)
    : { allValid: true, choices: {} };
  const allConflictsChosen = Boolean(!recon || boundChoices.allValid);

  const handleReloadLatestClick = async () => {
    if (isSaving || isUploading || reloading) return;
    const epochBefore = editEpochRef.current;
    const res = await onReloadLatest();
    if (!res?.ok || !res.settings) return;
    const latest = res.settings;
    saveMutation.reset();

    const liveComparable = canonicalJson(
      settingsMergeSnapshot(buildPreparedPayload(draftRef.current, savedSettingsRef.current.version)),
    );
    const isDirtyNow = liveComparable !== baselineRef.current || editEpochRef.current !== epochBefore;
    if (!isDirtyNow) {
      applyServerSettings(latest);
      notify(`Đã đồng bộ phiên bản mới nhất (v${latest.version}).`);
      return;
    }
    if (String(latest.version) === String(savedSettingsRef.current.version)) {
      notify(`Bản máy chủ hiện tại vẫn là v${latest.version}. Bản nháp của bạn được giữ nguyên.`);
      return;
    }
    mergeKnownProducts(latest);
    setConflictChoices({});
    setServerCandidate(latest);
  };

  const handleApplyReconciledCandidate = () => {
    if (!serverCandidate || !recon || !boundChoices.allValid) return;
    const candidateDraft = toDraft(serverCandidate);
    const merged = applyThreeWayMerge(
      baseMergeSnap,
      localMergeSnap,
      serverMergeSnap,
      SETTINGS_MERGE_FIELDS,
      boundChoices.choices,
    );

    const branchesField = SETTINGS_MERGE_FIELDS.find((f) => f.key === 'branches');
    const bannersField = SETTINGS_MERGE_FIELDS.find((f) => f.key === 'banners');
    const paymentField = SETTINGS_MERGE_FIELDS.find((f) => f.key === 'paymentMethods');

    const branchesFromLocal =
      branchesField.equals(merged.branches, localMergeSnap.branches) &&
      !branchesField.equals(localMergeSnap.branches, serverMergeSnap.branches);
    const bannersFromLocal =
      bannersField.equals(merged.banners, localMergeSnap.banners) &&
      !bannersField.equals(localMergeSnap.banners, serverMergeSnap.banners);
    const paymentsFromLocal =
      paymentField.equals(merged.paymentMethods, localMergeSnap.paymentMethods) &&
      !paymentField.equals(localMergeSnap.paymentMethods, serverMergeSnap.paymentMethods);

    const nextPaymentMethods = Array.isArray(candidateDraft.paymentMethods)
      ? candidateDraft.paymentMethods.map((pm) => {
          if (!paymentsFromLocal || !Array.isArray(draft.paymentMethods)) return pm;
          const localMatch = draft.paymentMethods.find((l) => l.code === pm.code);
          return localMatch ? { ...pm, enabled: localMatch.enabled } : pm;
        })
      : draft.paymentMethods;

    const nextDraft = {
      store: {
        name: merged.storeName,
        hotline: merged.storeHotline,
        email: merged.storeEmail,
      },
      shippingFeeInput: merged.shippingFee ?? '',
      hasShippingFee: merged.shippingFee !== null && merged.shippingFee !== undefined,
      paymentMethods: nextPaymentMethods,
      branches: branchesFromLocal ? draft.branches : candidateDraft.branches,
      banners: bannersFromLocal ? draft.banners : candidateDraft.banners,
      featuredProductIds: [...merged.featuredProductIds],
    };

    editEpochRef.current += 1;
    setSavedSettings(serverCandidate);
    setDraft(nextDraft);
    setBaselineComparable(
      canonicalJson(settingsMergeSnapshot(buildPreparedPayload(candidateDraft, serverCandidate.version))),
    );
    setServerCandidate(null);
    setConflictChoices({});
    saveMutation.reset();
    onClearReloadError?.();
    notify(`Đã hợp nhất cấu hình lên mốc v${serverCandidate.version}.`);
  };

  const handleDiscardDraftToCandidate = () => {
    if (!serverCandidate) return;
    applyServerSettings(serverCandidate);
    saveMutation.reset();
    onClearReloadError?.();
  };

  const updateStoreField = (key, value) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({ ...prev, store: { ...prev.store, [key]: value } }));
    setValidationErrors([]);
  };

  const updateShippingFee = (value) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({ ...prev, shippingFeeInput: value, hasShippingFee: true }));
    setValidationErrors([]);
  };

  const togglePaymentMethod = (code, enabled) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      paymentMethods: Array.isArray(prev.paymentMethods)
        ? prev.paymentMethods.map((pm) => (pm.code === code ? { ...pm, enabled } : pm))
        : prev.paymentMethods,
    }));
    setValidationErrors([]);
  };

  const addBranch = () => {
    if (isLocked || draft.branches.length >= MAX_BRANCHES) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      branches: [
        ...prev.branches,
        { key: crypto.randomUUID(), name: '', address: '', phone: '', openingHours: '', active: true },
      ],
    }));
    setValidationErrors([]);
  };

  const updateBranch = (key, patch) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.key === key ? { ...b, ...patch } : b)),
    }));
    setValidationErrors([]);
  };

  const removeBranch = (key) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      branches: prev.branches.filter((b) => b.key !== key),
    }));
    setValidationErrors([]);
  };

  const moveBranch = (index, direction) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({ ...prev, branches: moveItem(prev.branches, index, direction) }));
    setValidationErrors([]);
  };

  const addBanner = () => {
    if (isLocked || isUploading || draft.banners.length >= MAX_BANNERS) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      banners: [
        ...prev.banners,
        {
          key: crypto.randomUUID(),
          imageId: '',
          imageUrl: '',
          title: '',
          subtitle: '',
          linkPath: '/products',
          active: true,
          startsAtInput: '',
          endsAtInput: '',
          initialStartsAtInput: '',
          initialEndsAtInput: '',
          initialStartsAt: null,
          initialEndsAt: null,
        },
      ],
    }));
    setValidationErrors([]);
  };

  const updateBanner = (key, patch) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      banners: prev.banners.map((b) => (b.key === key ? { ...b, ...patch } : b)),
    }));
    setValidationErrors([]);
  };

  const removeBanner = (key) => {
    if (isLocked || isUploading) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      banners: prev.banners.filter((b) => b.key !== key),
    }));
    setUploadErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setValidationErrors([]);
  };

  const moveBanner = (index, direction) => {
    if (isLocked || isUploading) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({ ...prev, banners: moveItem(prev.banners, index, direction) }));
    setValidationErrors([]);
  };

  const handleBannerFile = async (bannerKey, file) => {
    if (!file || isLocked || uploadingKey) return;
    setUploadingKey(bannerKey);
    setUploadErrors((prev) => ({ ...prev, [bannerKey]: null }));
    try {
      const uploaded = await uploadAdminBannerImage(file);
      if (!activeBannerKeysRef.current.has(bannerKey)) {
        return;
      }
      editEpochRef.current += 1;
      setDraft((prev) => ({
        ...prev,
        banners: prev.banners.map((b) =>
          b.key === bannerKey
            ? { ...b, imageId: uploaded.imageId, imageUrl: uploaded.imageUrl || '' }
            : b,
        ),
      }));
      setValidationErrors([]);
      notify('Đã tải ảnh banner lên.');
    } catch (err) {
      if (activeBannerKeysRef.current.has(bannerKey)) {
        setUploadErrors((prev) => ({ ...prev, [bannerKey]: err }));
      }
    } finally {
      setUploadingKey(null);
    }
  };

  const addFeaturedProduct = (product) => {
    if (isLocked || !product?.id) return;
    if (draft.featuredProductIds.includes(product.id)) return;
    if (draft.featuredProductIds.length >= MAX_FEATURED) return;
    editEpochRef.current += 1;
    setKnownProducts((prev) => ({ ...prev, [product.id]: product }));
    setDraft((prev) => ({
      ...prev,
      featuredProductIds: [...prev.featuredProductIds, product.id],
    }));
    setValidationErrors([]);
  };

  const removeFeaturedProduct = (productId) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      featuredProductIds: prev.featuredProductIds.filter((id) => id !== productId),
    }));
    setValidationErrors([]);
  };

  const moveFeaturedProduct = (index, direction) => {
    if (isLocked) return;
    editEpochRef.current += 1;
    setDraft((prev) => ({
      ...prev,
      featuredProductIds: moveItem(prev.featuredProductIds, index, direction),
    }));
    setValidationErrors([]);
  };

  const handleProductSearchChange = (value) => {
    setProductSearchInput(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setProductQueryText(value.trim());
      setProductPage(1);
    }, 300);
  };

  const handleResetToSaved = () => {
    if (isLocked || isUploading) return;
    editEpochRef.current += 1;
    applyServerSettings(serverCandidate ?? savedSettings);
    saveMutation.reset();
    onClearReloadError?.();
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (isLocked || isUploading || !isDirty) return;
    saveMutation.reset();
    const prepared = buildPreparedPayload(draft, savedSettings.version);
    const check = validateStoreSettingsDraft(prepared);
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }
    setValidationErrors([]);
    saveMutation.mutate(prepared);
  };

  const pickerItems = productsQuery.data?.items || [];
  const pickerTotal = productsQuery.data?.totalItems ?? 0;

  return (
    <>
      <PageHeading
        title="Cài đặt cửa hàng & Trang chủ"
        description={
          savedSettings.updatedAt
            ? `Phiên bản v${savedSettings.version} · Cập nhật ${formatDateTime(savedSettings.updatedAt)}${savedSettings.updatedBy ? ` bởi #${savedSettings.updatedBy}` : ''}`
            : `Phiên bản v${savedSettings.version}`
        }
      >
        <Badge tone="brand">v{savedSettings.version}</Badge>
        <Button
          size="compact"
          emphasis="outline"
          disabled={isSaving || isUploading || reloading}
          onClick={handleReloadLatestClick}
        >
          {reloading ? 'Đang tải lại…' : 'Tải lại từ máy chủ'}
        </Button>
      </PageHeading>

      <div className="admin-tabs" aria-label="Mục cài đặt cửa hàng">
        {[
          ['store', 'Cửa hàng & Chi nhánh'],
          ['banners', `Banner trang chủ (${draft.banners.length}/${MAX_BANNERS})`],
          ['featured', `Sản phẩm nổi bật (${draft.featuredProductIds.length}/${MAX_FEATURED})`],
          ['revisions', 'Lịch sử cấu hình'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            disabled={isLocked}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'revisions' ? (
        <StoreRevisionsTab active />
      ) : (
        <form onSubmit={handleSave} className="admin-form" noValidate>
          <div className="admin-save-bar admin-save-bar--top">
            <span>
              {isDirty
                ? `Có thay đổi chưa lưu (đang sửa từ v${savedSettings.version})`
                : `Đã đồng bộ phiên bản v${savedSettings.version}`}
            </span>
            <div className="admin-actions">
              <Button
                type="button"
                size="compact"
                emphasis="outline"
                disabled={!isDirty || isLocked || isUploading}
                onClick={handleResetToSaved}
              >
                Khôi phục bản đã lưu
              </Button>
              <Button
                type="submit"
                size="compact"
                disabled={!isDirty || isUploading || isLocked}
                loading={isSaving}
              >
                Lưu cấu hình
              </Button>
            </div>
          </div>

          {reloadError && (
            <AdminErrorAlert error={reloadError} onRetry={handleReloadLatestClick} />
          )}

          {serverCandidate && recon && (
            <Alert>
              <div>
                <strong>
                  Máy chủ hiện có phiên bản mới hơn v{serverCandidate.version} (bản nháp đang dựa trên v{savedSettings.version}).
                </strong>
                {recon.autoMerged.length > 0 && (
                  <p style={{ margin: '4px 0' }}>
                    Mục bạn chưa sửa sẽ tự động cập nhật theo máy chủ:{' '}
                    {recon.autoMerged.map((m) => m.label).join(', ')}.
                  </p>
                )}
                {recon.hasConflicts && (
                  <div style={{ margin: '8px 0' }}>
                    <p style={{ margin: '0 0 6px' }}>
                      Các mục sau có thay đổi ở cả hai phía — hãy chọn phiên bản muốn giữ:
                    </p>
                    {recon.conflicts.map((c) => (
                      <div key={c.key} style={{ marginBottom: 8 }}>
                        <strong>{c.label}:</strong>
                        <div className="admin-actions" style={{ marginTop: 4 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="radio"
                              name={`settings-conflict-${conflictRevisionKey}-${c.key}`}
                              checked={
                                getBoundConflictChoice(conflictChoices, conflictRevisionKey, c) === 'local'
                              }
                              onChange={() =>
                                setConflictChoices((prev) =>
                                  setBoundConflictChoice(prev, conflictRevisionKey, c, 'local'),
                                )
                              }
                            />
                            <span>Bản nháp: {formatSettingsConflictValue(c.key, c.local)}</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input
                              type="radio"
                              name={`settings-conflict-${conflictRevisionKey}-${c.key}`}
                              checked={
                                getBoundConflictChoice(conflictChoices, conflictRevisionKey, c) === 'server'
                              }
                              onChange={() =>
                                setConflictChoices((prev) =>
                                  setBoundConflictChoice(prev, conflictRevisionKey, c, 'server'),
                                )
                              }
                            />
                            <span>Máy chủ: {formatSettingsConflictValue(c.key, c.server)}</span>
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
                    disabled={isLocked || isUploading || !allConflictsChosen}
                    onClick={handleApplyReconciledCandidate}
                  >
                    {recon.hasConflicts
                      ? `Áp dụng lựa chọn & cập nhật mốc v${serverCandidate.version}`
                      : `Hợp nhất & cập nhật mốc v${serverCandidate.version}`}
                  </Button>
                  <Button
                    type="button"
                    size="compact"
                    emphasis="outline"
                    disabled={isLocked || isUploading}
                    onClick={handleDiscardDraftToCandidate}
                  >
                    Hủy bản nháp &amp; dùng bản máy chủ (v{serverCandidate.version})
                  </Button>
                </div>
              </div>
            </Alert>
          )}

          {validationErrors.length > 0 && (
            <Alert>
              <strong>Vui lòng kiểm tra lại cấu hình trước khi lưu:</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {validationErrors.map((msg, idx) => (
                  <li key={`${idx}-${msg}`}>{msg}</li>
                ))}
              </ul>
            </Alert>
          )}

          {saveMutation.error && (
            <AdminErrorAlert
              error={saveMutation.error}
              onReload={handleReloadLatestClick}
            />
          )}

          {tab === 'store' && (
            <>
              <Panel title="Thông tin cửa hàng">
                <div className="admin-field-grid">
                  <FormField
                    label="Tên cửa hàng *"
                    maxLength={120}
                    value={draft.store.name}
                    disabled={isLocked}
                    onChange={(e) => updateStoreField('name', e.target.value)}
                    required
                  />
                  <FormField
                    label="Hotline liên hệ"
                    placeholder="Vd: 1900 1234 hoặc 028 1234 5678"
                    maxLength={20}
                    value={draft.store.hotline}
                    disabled={isLocked}
                    onChange={(e) => updateStoreField('hotline', e.target.value)}
                  />
                  <FormField
                    label="Email liên hệ"
                    type="email"
                    placeholder="Vd: support@chamtech.vn"
                    maxLength={254}
                    value={draft.store.email}
                    disabled={isLocked}
                    onChange={(e) => updateStoreField('email', e.target.value)}
                  />
                </div>
              </Panel>

              <Panel
                title="Vận chuyển & Thanh toán"
                description="Cấu hình phí giao hàng cố định (áp dụng cho đơn hàng mới) và bật/tắt phương thức thanh toán trên storefront."
              >
                <div className="admin-field-grid">
                  <FormField
                    label="Phí vận chuyển cố định (VND) *"
                    type="text"
                    inputMode="numeric"
                    placeholder="Vd: 30000"
                    hint="Số nguyên từ 0 đến 10.000.000 VND. Không thay đổi phí của các đơn hàng đã đặt."
                    value={draft.shippingFeeInput}
                    disabled={isLocked}
                    onChange={(e) => updateShippingFee(e.target.value)}
                  />
                </div>

                {Array.isArray(draft.paymentMethods) && draft.paymentMethods.length > 0 && (
                  <div className="admin-form" style={{ marginTop: 12, gap: 12 }}>
                    <strong style={{ fontSize: 13 }}>Phương thức thanh toán (tối thiểu 1 phương thức đang bật)</strong>
                    <div className="admin-check-list">
                      {draft.paymentMethods.map((pm) => (
                        <label key={pm.code}>
                          <input
                            type="checkbox"
                            checked={pm.enabled}
                            disabled={isLocked}
                            onChange={(e) => togglePaymentMethod(pm.code, e.target.checked)}
                          />
                          <span>
                            <strong>{pm.name}</strong> ({pm.code})
                          </span>
                          <Badge tone={pm.integrationAvailable ? 'success' : 'warning'}>
                            {pm.integrationAvailable ? 'Sẵn sàng tích hợp' : 'Chưa cấu hình cổng'}
                          </Badge>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </Panel>

              <Panel
                title="Chi nhánh cửa hàng"
                description={`Tối đa ${MAX_BRANCHES} chi nhánh.`}
                actions={
                  <Button
                    size="compact"
                    emphasis="outline"
                    disabled={isLocked || draft.branches.length >= MAX_BRANCHES}
                    onClick={addBranch}
                  >
                    Thêm chi nhánh
                  </Button>
                }
              >
                {draft.branches.length === 0 ? (
                  <p className="admin-helper">Chưa có chi nhánh nào. Nhấn &ldquo;Thêm chi nhánh&rdquo; để bắt đầu.</p>
                ) : (
                  draft.branches.map((branch, index) => (
                    <fieldset className="admin-variant" key={branch.key}>
                      <legend>Chi nhánh {index + 1}</legend>
                      <div className="admin-field-grid">
                        <FormField
                          label="Tên chi nhánh *"
                          maxLength={120}
                          value={branch.name}
                          disabled={isLocked}
                          onChange={(e) => updateBranch(branch.key, { name: e.target.value })}
                          required
                        />
                        <FormField
                          label="Địa chỉ *"
                          maxLength={300}
                          value={branch.address}
                          disabled={isLocked}
                          onChange={(e) => updateBranch(branch.key, { address: e.target.value })}
                          required
                        />
                        <FormField
                          label="Số điện thoại"
                          maxLength={20}
                          value={branch.phone}
                          disabled={isLocked}
                          onChange={(e) => updateBranch(branch.key, { phone: e.target.value })}
                        />
                        <FormField
                          label="Giờ mở cửa"
                          placeholder="Vd: 08:00-21:00"
                          maxLength={120}
                          value={branch.openingHours}
                          disabled={isLocked}
                          onChange={(e) => updateBranch(branch.key, { openingHours: e.target.value })}
                        />
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 12px' }}>
                        <input
                          type="checkbox"
                          checked={branch.active}
                          disabled={isLocked}
                          onChange={(e) => updateBranch(branch.key, { active: e.target.checked })}
                        />
                        <span>Hiển thị công khai trên storefront</span>
                      </label>

                      <div className="admin-actions">
                        <Button
                          size="compact"
                          emphasis="outline"
                          disabled={isLocked || index === 0}
                          onClick={() => moveBranch(index, -1)}
                        >
                          Đưa lên
                        </Button>
                        <Button
                          size="compact"
                          emphasis="outline"
                          disabled={isLocked || index === draft.branches.length - 1}
                          onClick={() => moveBranch(index, 1)}
                        >
                          Đưa xuống
                        </Button>
                        <Button
                          size="compact"
                          emphasis="outline"
                          intent="danger"
                          disabled={isLocked}
                          onClick={() => removeBranch(branch.key)}
                        >
                          Xóa chi nhánh
                        </Button>
                      </div>
                    </fieldset>
                  ))
                )}
              </Panel>
            </>
          )}

          {tab === 'banners' && (
            <Panel
              title="Banner trang chủ"
              description={`Tối đa ${MAX_BANNERS} banner. Mỗi banner cần ảnh JPG/PNG/WebP đã tải lên qua hệ thống media.`}
              actions={
                <Button
                  size="compact"
                  emphasis="outline"
                  disabled={isLocked || isUploading || draft.banners.length >= MAX_BANNERS}
                  onClick={addBanner}
                >
                  Thêm banner
                </Button>
              }
            >
              {draft.banners.length === 0 ? (
                <p className="admin-helper">Chưa có banner nào.</p>
              ) : (
                draft.banners.map((banner, index) => {
                  const isBannerUploading = uploadingKey === banner.key;
                  const bannerUploadError = uploadErrors[banner.key];
                  return (
                    <fieldset className="admin-variant" key={banner.key}>
                      <legend>Banner {index + 1}</legend>

                      <div className="admin-form" style={{ marginBottom: 12 }}>
                        <label className="admin-upload">
                          {isBannerUploading
                            ? 'Đang tải ảnh banner lên…'
                            : banner.imageId
                              ? 'Thay đổi ảnh banner (JPG, PNG, WebP ≤ 10 MiB)'
                              : 'Chọn ảnh banner để tải lên (JPG, PNG, WebP ≤ 10 MiB) *'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={isLocked || isUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              handleBannerFile(banner.key, file);
                            }}
                          />
                        </label>
                        {banner.imageId && (
                          <small className="admin-block-muted">Image ID: {banner.imageId}</small>
                        )}
                        {bannerUploadError && <AdminErrorAlert error={bannerUploadError} />}
                      </div>

                      <div className="admin-field-grid">
                        <FormField
                          label="Tiêu đề banner *"
                          maxLength={120}
                          value={banner.title}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { title: e.target.value })}
                          required
                        />
                        <FormField
                          label="Phụ đề"
                          maxLength={300}
                          value={banner.subtitle}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { subtitle: e.target.value })}
                        />
                        <FormField
                          label="Đường dẫn nội bộ"
                          placeholder="Vd: /products"
                          hint="Bắt đầu bằng một dấu / (không khoảng trắng hoặc \\)."
                          maxLength={300}
                          value={banner.linkPath}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { linkPath: e.target.value })}
                        />
                        <FormField
                          label="Bắt đầu hiển thị"
                          type="datetime-local"
                          step="1"
                          value={banner.startsAtInput}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { startsAtInput: e.target.value })}
                        />
                        <FormField
                          label="Kết thúc hiển thị"
                          type="datetime-local"
                          step="1"
                          value={banner.endsAtInput}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { endsAtInput: e.target.value })}
                        />
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 12px' }}>
                        <input
                          type="checkbox"
                          checked={banner.active}
                          disabled={isLocked}
                          onChange={(e) => updateBanner(banner.key, { active: e.target.checked })}
                        />
                        <span>Hiển thị trên trang chủ</span>
                      </label>

                      <div className="admin-actions">
                        <Button
                          size="compact"
                          emphasis="outline"
                          disabled={isLocked || isUploading || index === 0}
                          onClick={() => moveBanner(index, -1)}
                        >
                          Đưa lên
                        </Button>
                        <Button
                          size="compact"
                          emphasis="outline"
                          disabled={isLocked || isUploading || index === draft.banners.length - 1}
                          onClick={() => moveBanner(index, 1)}
                        >
                          Đưa xuống
                        </Button>
                        <Button
                          size="compact"
                          emphasis="outline"
                          intent="danger"
                          disabled={isLocked || isUploading}
                          onClick={() => removeBanner(banner.key)}
                        >
                          Xóa banner
                        </Button>
                      </div>

                      <div className="admin-banner-preview" aria-label={`Xem trước banner ${index + 1}`}>
                        <div className="admin-banner-preview__copy">
                          <span className="admin-banner-preview__badge">CHẠM TECH</span>
                          <h2>{banner.title || 'Tiêu đề banner'}</h2>
                          {banner.subtitle && (
                            <p className="admin-banner-preview__subtitle">{banner.subtitle}</p>
                          )}
                          <span
                            className={`admin-banner-preview__cta${
                              typeof banner.linkPath === 'string' && /^\/(?!\/)[^\\\s]*$/.test(banner.linkPath)
                                ? ''
                                : ' admin-banner-preview__cta--disabled'
                            }`}
                          >
                            Xem chi tiết →
                          </span>
                        </div>
                        <div className="admin-banner-preview__visual">
                          {banner.imageUrl ? (
                            <img
                              src={banner.imageUrl}
                              alt={banner.title || `Banner ${index + 1}`}
                            />
                          ) : (
                            <span className="admin-banner-preview__empty">Chưa có ảnh</span>
                          )}
                        </div>
                      </div>
                    </fieldset>
                  );
                })
              )}
            </Panel>
          )}

          {tab === 'featured' && (
            <div className="admin-split admin-featured-split">
              <Panel
                title="Sản phẩm nổi bật đã chọn"
                description={`Hiển thị theo thứ tự từ trên xuống dưới (tối đa ${MAX_FEATURED} sản phẩm đang bán).`}
                actions={<Badge tone="brand">{draft.featuredProductIds.length}/{MAX_FEATURED}</Badge>}
              >
                {draft.featuredProductIds.length === 0 ? (
                  <Empty
                    title="Chưa chọn sản phẩm nổi bật"
                    description="Chọn sản phẩm đang bán ở bảng bên cạnh để đưa lên trang chủ."
                  />
                ) : (
                  <AdminTable
                    label="Danh sách sản phẩm nổi bật"
                    columns={[{ label: 'Thứ tự' }, { label: 'Sản phẩm' }, { label: 'Thao tác' }]}
                  >
                    {draft.featuredProductIds.map((productId, index) => {
                      const info = knownProducts[productId];
                      return (
                        <tr key={productId}>
                          <td><strong>#{index + 1}</strong></td>
                          <td>
                            <Link className="admin-text-link" to={`/admin/products/${productId}/edit`}>
                              {info?.name || productId}
                            </Link>
                            <small className="admin-block-muted">
                              {(info?.displayPrice?.amount ?? info?.sellingPrice?.amount) != null
                                ? `${money(info?.displayPrice?.amount ?? info?.sellingPrice?.amount)} · `
                                : ''}
                              {productId}
                            </small>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <button
                                type="button"
                                disabled={isLocked || index === 0}
                                onClick={() => moveFeaturedProduct(index, -1)}
                              >
                                Lên
                              </button>
                              <button
                                type="button"
                                disabled={isLocked || index === draft.featuredProductIds.length - 1}
                                onClick={() => moveFeaturedProduct(index, 1)}
                              >
                                Xuống
                              </button>
                              <button
                                type="button"
                                disabled={isLocked}
                                onClick={() => removeFeaturedProduct(productId)}
                              >
                                Bỏ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </AdminTable>
                )}
              </Panel>

              <Panel
                title="Chọn sản phẩm đang bán (PUBLISHED)"
                description="Chỉ sản phẩm đang ở trạng thái Đang bán mới hợp lệ làm sản phẩm nổi bật."
              >
                <div className="admin-toolbar">
                  <input
                    className="admin-search-input"
                    aria-label="Tìm sản phẩm đang bán"
                    placeholder="Tìm theo tên sản phẩm hoặc SKU…"
                    value={productSearchInput}
                    onChange={(e) => handleProductSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        clearTimeout(debounceRef.current);
                        setProductQueryText(productSearchInput.trim());
                        setProductPage(1);
                      }
                    }}
                  />
                </div>

                {productsQuery.error && (
                  <AdminErrorAlert
                    error={productsQuery.error}
                    onReload={() => productsQuery.refetch()}
                    onRetry={() => productsQuery.refetch()}
                  />
                )}

                {!productsQuery.error && (
                  productsQuery.isPending ? (
                    <div className="admin-loading" role="status">Đang tải danh sách sản phẩm…</div>
                  ) : pickerItems.length === 0 ? (
                    <Empty
                      title="Không có sản phẩm đang bán phù hợp"
                      description="Thử từ khóa khác hoặc kiểm tra trạng thái đăng bán của sản phẩm."
                    />
                  ) : (
                    <>
                      <AdminTable
                        label="Danh sách sản phẩm đang bán"
                        columns={[{ label: 'Sản phẩm' }, { label: 'Thao tác' }]}
                      >
                        {pickerItems.map((product) => {
                          const selected = draft.featuredProductIds.includes(product.id);
                          const full = draft.featuredProductIds.length >= MAX_FEATURED;
                          return (
                            <tr key={product.id}>
                              <td>
                                <strong>{product.name}</strong>
                                <small className="admin-block-muted">
                                  {product.category?.name || '—'} · {product.id}
                                </small>
                              </td>
                              <td>
                                <div className="admin-row-actions">
                                  <button
                                    type="button"
                                    disabled={isLocked || selected || full}
                                    onClick={() => addFeaturedProduct(product)}
                                  >
                                    {selected ? 'Đã chọn' : 'Thêm'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </AdminTable>
                      <Pagination
                        count={pickerTotal}
                        page={productPage}
                        size={productPageSize}
                        onPage={setProductPage}
                        onSize={(nextSize) => {
                          setProductPageSize(nextSize);
                          setProductPage(1);
                        }}
                      />
                    </>
                  )
                )}
              </Panel>
            </div>
          )}

        </form>
      )}
    </>
  );
}

export default function LiveSettingsScreen() {
  const { generation } = useAuth();
  const [reloadError, setReloadError] = useState(null);
  const [reloading, setReloading] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['admin', 'store-settings', 'current', generation],
    queryFn: ({ signal }) => getAdminStoreSettings({ signal }),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const handleReloadLatest = async () => {
    setReloadError(null);
    setReloading(true);
    try {
      const res = await settingsQuery.refetch();
      if (res.error) {
        setReloadError(res.error);
        return { ok: false, error: res.error };
      }
      return { ok: true, settings: res.data };
    } finally {
      setReloading(false);
    }
  };

  if (settingsQuery.isPending && !settingsQuery.data) {
    return <div className="admin-loading" role="status">Đang tải cài đặt cửa hàng…</div>;
  }

  if (settingsQuery.error && !settingsQuery.data) {
    return (
      <>
        <PageHeading title="Cài đặt cửa hàng & Trang chủ" />
        <AdminErrorAlert
          error={settingsQuery.error}
          onReload={handleReloadLatest}
          onRetry={handleReloadLatest}
        />
      </>
    );
  }

  const settings = settingsQuery.data;
  if (!settings) {
    return <Empty title="Không thể tải cài đặt cửa hàng" />;
  }

  return (
    <StoreSettingsEditor
      key={generation}
      initialSettings={settings}
      reloadError={reloadError}
      reloading={reloading}
      onReloadLatest={handleReloadLatest}
      onClearReloadError={() => setReloadError(null)}
    />
  );
}
