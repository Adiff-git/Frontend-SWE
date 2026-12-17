import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import Button from '../../../components/Button';
import { listAdminCategories, listAllAdminTaxonomy } from '../../../api/adminCatalog';
import { getAdminSalesOverview } from '../../../api/adminSales';
import useAuth from '../../../hooks/useAuth';
import {
  dateInputToUtcDayEndExclusive,
  dateInputToUtcDayStart,
  formatDateTime,
  formatInteger,
  hasIsoControlChar,
  isValidUuid,
  money,
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_TONES,
  utcCalendarDaysBetween,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { AdminErrorAlert } from './LiveShared';

function buildPresetWindow(preset, anchorIso) {
  if (preset === '30' || preset === 'custom') return { from: undefined, to: undefined };
  const days = preset === '7' ? 7 : 90;
  const end = new Date(anchorIso);
  const start = new Date(end);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: start.toISOString(), to: end.toISOString() };
}

const VALID_PRESETS = new Set(['7', '30', '90', 'custom']);

export default function LiveProductOverviewScreen() {
  const { generation } = useAuth();
  const location = useLocation();
  const { params, update, updateMany, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 10_000,
  });

  const [anchorIso, setAnchorIso] = useState(() => new Date().toISOString());

  const rawPreset = params.get('preset') || '30';
  const preset = VALID_PRESETS.has(rawPreset) ? rawPreset : '30';
  const customFrom = params.get('from') || '';
  const customTo = params.get('to') || '';

  const q = (params.get('q') || '').trim();
  const rawCategory = params.get('category') || '';
  const categoryId = isValidUuid(rawCategory) ? rawCategory : '';
  const sort = params.get('sort') === 'value' ? 'value' : 'units';

  const search = useUrlSyncedInput(
    q,
    (nextQ) => update('q', nextQ),
    { navigationKey: `${location.key}|${location.search}` },
  );

  const handleClear = () => {
    search.reset();
    clear();
  };

  const customIncomplete = preset === 'custom' && (!customFrom || !customTo);
  const customInvalidOrder = preset === 'custom' && Boolean(customFrom && customTo && customFrom > customTo);
  const customDaySpan =
    preset === 'custom' && customFrom && customTo && !customInvalidOrder
      ? utcCalendarDaysBetween(customFrom, customTo)
      : null;
  const customTooLong = preset === 'custom' && customDaySpan !== null && customDaySpan >= 366;

  const presetWindow = buildPresetWindow(preset, anchorIso);
  const parsedFromIso =
    preset === 'custom' && !customIncomplete && !customInvalidOrder && !customTooLong
      ? dateInputToUtcDayStart(customFrom)
      : undefined;
  const parsedToIso =
    preset === 'custom' && !customIncomplete && !customInvalidOrder && !customTooLong
      ? dateInputToUtcDayEndExclusive(customTo)
      : undefined;
  const customInvalidDate =
    preset === 'custom' &&
    !customIncomplete &&
    !customInvalidOrder &&
    !customTooLong &&
    (!parsedFromIso || !parsedToIso);

  const fromIso = preset === 'custom' ? parsedFromIso : presetWindow.from;
  const toIso = preset === 'custom' ? parsedToIso : presetWindow.to;

  const invalidQuery = Boolean(q) && ([...q].length > 100 || hasIsoControlChar(q));
  const hasRangeBlock = customIncomplete || customInvalidOrder || customTooLong || customInvalidDate;
  const hasPageError = invalidPage || invalidOffset;
  const hasValidationBlock = hasRangeBlock || invalidQuery || hasPageError;

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'all', generation],
    queryFn: ({ signal }) => listAllAdminTaxonomy(listAdminCategories, { sort: 'name,asc', signal }),
    staleTime: 60 * 1000,
    retry: false,
  });

  const salesQuery = useQuery({
    queryKey: [
      'admin',
      'sales',
      'overview',
      'products',
      generation,
      { preset, fromIso, toIso, page: requestedPage - 1, size, sort, categoryId, q },
    ],
    queryFn: ({ signal }) =>
      getAdminSalesOverview(
        {
          from: fromIso,
          to: toIso,
          page: requestedPage - 1,
          size,
          sort,
          categoryId: categoryId || undefined,
          q,
        },
        { signal },
      ),
    enabled: !hasValidationBlock,
    retry: false,
  });

  const handlePresetChange = (nextPreset) => {
    if (nextPreset === '7' || nextPreset === '90') {
      setAnchorIso(new Date().toISOString());
    }
    updateMany({
      preset: nextPreset === '30' ? '' : nextPreset,
      ...(nextPreset !== 'custom' ? { from: '', to: '' } : {}),
      page: '',
    });
  };

  const handleCustomDateChange = (which, value) => {
    updateMany({ [which]: value, page: '' });
  };

  const handleRefresh = () => {
    if (preset === '7' || preset === '90') {
      setAnchorIso(new Date().toISOString());
    } else {
      salesQuery.refetch();
    }
  };

  const data = salesQuery.data;
  const topProducts = data?.topProducts;
  const rows = topProducts?.items || [];
  const totalElements = topProducts?.totalElements ?? 0;
  const hasFilters = Boolean(q || search.value || categoryId || sort !== 'units');
  const showPagination = !hasValidationBlock && !salesQuery.error && (totalElements > 0 || requestedPage > 1);
  const periodTimezone = data?.period?.timezone || 'UTC';
  const showLoading = !hasValidationBlock && !salesQuery.error && salesQuery.isFetching && !data;

  return (
    <>
      <PageHeading
        title="Tổng quan doanh số sản phẩm"
        description={
          data?.period && !hasValidationBlock
            ? `Kỳ dữ liệu (${periodTimezone}): ${formatDateTime(data.period.from, { timeZone: periodTimezone })} – ${formatDateTime(data.period.to, { timeZone: periodTimezone })}${data.asOf ? ` · Cập nhật lúc ${formatDateTime(data.asOf, { timeZone: periodTimezone })}` : ''}`
            : 'Số liệu bán hàng theo sản phẩm từ đơn hoàn tất.'
        }
      >
        <Button
          size="compact"
          emphasis="outline"
          onClick={handleRefresh}
          disabled={salesQuery.isFetching || hasValidationBlock}
        >
          {salesQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
        <Link className="admin-link-button admin-link-button--outline" to="/admin/products">
          Danh sách sản phẩm
        </Link>
      </PageHeading>

      <div className="admin-tabs" aria-label="Chọn khoảng thời gian">
        {[
          ['7', '7 ngày qua'],
          ['30', '30 ngày qua (mặc định)'],
          ['90', '90 ngày qua'],
          ['custom', 'Tùy chọn ngày'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={preset === key}
            onClick={() => handlePresetChange(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {preset === 'custom' && (
        <Panel title="Khoảng ngày tùy chọn (UTC, tối đa 366 ngày)">
          <div className="admin-toolbar">
            <label>
              Từ ngày (UTC){' '}
              <input
                type="date"
                aria-label="Từ ngày"
                value={customFrom}
                onChange={(e) => handleCustomDateChange('from', e.target.value)}
              />
            </label>
            <label>
              Đến ngày (UTC){' '}
              <input
                type="date"
                aria-label="Đến ngày"
                value={customTo}
                onChange={(e) => handleCustomDateChange('to', e.target.value)}
              />
            </label>
          </div>
          {customIncomplete && (
            <p className="admin-helper">
              Vui lòng chọn đầy đủ cả ngày bắt đầu và ngày kết thúc để xem báo cáo.
            </p>
          )}
          {customInvalidOrder && (
            <Alert>Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</Alert>
          )}
          {customTooLong && (
            <Alert>Khoảng thời gian tùy chọn không được vượt quá 366 ngày (UTC).</Alert>
          )}
          {customInvalidDate && (
            <Alert>Ngày bắt đầu hoặc ngày kết thúc không hợp lệ (hỗ trợ năm 0001–9999).</Alert>
          )}
        </Panel>
      )}

      {!hasValidationBlock && salesQuery.error && (
        <AdminErrorAlert
          error={salesQuery.error}
          onReload={handleRefresh}
          onRetry={handleRefresh}
        />
      )}

      {data && !hasValidationBlock && !salesQuery.error && (
        <div className="admin-metrics admin-metrics--three">
          <div>
            <span>Sản phẩm đã bán</span>
            <strong>{formatInteger(data.completedUnitsSold ?? 0)}</strong>
            <small>{formatInteger(data.completedOrders ?? 0)} đơn hoàn tất</small>
          </div>
          <div>
            <span>Doanh thu đơn hoàn tất</span>
            <strong>{money(data.completedOrderValue?.amount)}</strong>
            <small>Đơn đặt trong kỳ: {formatInteger(data.ordersPlaced ?? 0)}</small>
          </div>
          <div>
            <span>Sản phẩm ngoài danh mục hiện tại</span>
            <strong>{formatInteger(data.unlinkedProducts?.unitsSold ?? 0)}</strong>
            <small>{money(data.unlinkedProducts?.merchandiseSalesValue?.amount)}</small>
          </div>
        </div>
      )}

      <Panel
        title="Hiệu suất theo sản phẩm"
        actions={!hasValidationBlock ? <Badge tone="brand">{formatInteger(totalElements)} sản phẩm</Badge> : null}
      >
        <div className="admin-toolbar">
          <input
            className="admin-search-input"
            aria-label="Tìm sản phẩm trong báo cáo"
            placeholder="Tìm theo tên sản phẩm…"
            maxLength={100}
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
            aria-label="Danh mục"
            value={categoryId}
            onChange={(e) => update('category', e.target.value)}
          >
            <option value="">Tất cả danh mục</option>
            {(categoriesQuery.data?.items || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Sắp xếp theo"
            value={sort}
            onChange={(e) => update('sort', e.target.value)}
          >
            <option value="units">Số lượng bán cao nhất</option>
            <option value="value">Doanh số cao nhất</option>
          </select>
          {hasFilters && (
            <Button size="compact" emphasis="outline" onClick={handleClear}>
              Xóa bộ lọc
            </Button>
          )}
        </div>

        {invalidQuery && (
          <Alert>Từ khóa tìm kiếm tối đa 100 ký tự và không chứa ký tự điều khiển.</Alert>
        )}
        {hasPageError && (
          <Alert>
            {invalidOffset
              ? 'Vị trí trang vượt quá giới hạn truy vấn của hệ thống (tối đa 10.000 bản ghi).'
              : 'Tham số trang không hợp lệ.'}{' '}
            <button type="button" className="admin-text-link" onClick={() => update('page', '')}>
              Quay về trang 1
            </button>
          </Alert>
        )}

        {showLoading && (
          <div className="admin-loading" role="status">Đang tải tổng quan sản phẩm…</div>
        )}

        {!hasValidationBlock && !salesQuery.error && data && (
          rows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn dữ liệu' : 'Chưa có dữ liệu doanh số sản phẩm'}
              description="Không có sản phẩm bán được trong kỳ hoặc bộ lọc hiện tại."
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
              label="Doanh số sản phẩm"
              columns={[
                { label: 'Sản phẩm' },
                { label: 'Trạng thái' },
                { label: 'Tồn kho' },
                { label: 'Đã bán' },
                { label: 'Doanh số hàng hóa' },
              ]}
            >
              {rows.map((item, idx) => (
                <tr key={item.productId || `${item.productNameSnapshot}-${idx}`}>
                  <td>
                    {item.productId ? (
                      <Link className="admin-text-link" to={`/admin/products/${item.productId}/edit`}>
                        {item.productNameSnapshot}
                      </Link>
                    ) : (
                      <span>{item.productNameSnapshot}</span>
                    )}
                  </td>
                  <td>
                    {item.status ? (
                      <Badge tone={PRODUCT_STATUS_TONES[item.status] || 'neutral'}>
                        {PRODUCT_STATUS_LABELS[item.status] || item.status}
                      </Badge>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{item.onHand != null ? formatInteger(item.onHand) : '—'}</td>
                  <td><strong>{formatInteger(item.unitsSold ?? 0)}</strong></td>
                  <td><strong>{money(item.merchandiseSalesValue?.amount)}</strong></td>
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
