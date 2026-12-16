import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import Button from '../../../components/Button';
import { getAdminBehaviorOverview } from '../../../api/adminBehavior';
import { listAdminCategories, listAllAdminTaxonomy } from '../../../api/adminCatalog';
import {
  exportAdminSalesStatisticsCsv,
  getAdminSalesStatistics,
} from '../../../api/adminSales';
import useAuth from '../../../hooks/useAuth';
import {
  dateInputToUtcDayEndExclusive,
  dateInputToUtcDayStart,
  formatDateTime,
  formatInteger,
  hasIsoControlChar,
  isValidUuid,
  money,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_METHOD_LABELS,
  PRODUCT_STATUS_LABELS,
  PRODUCT_STATUS_TONES,
  utcCalendarDaysBetween,
} from '../adminErrors';
import { AdminTable, Alert, Badge, Empty, PageHeading, Pagination, Panel } from '../shared';
import { useListState, useUrlSyncedInput } from '../useListState';
import { AdminErrorAlert } from './LiveShared';
import { useLiveAdmin } from './liveAdminContext';

const EVENT_LABELS = [
  ['PRODUCT_VIEW', 'Lượt xem sản phẩm'],
  ['PRODUCT_CLICK', 'Lượt nhấp sản phẩm'],
  ['SEARCH', 'Lượt tìm kiếm'],
  ['WISHLIST_ADD', 'Thêm vào yêu thích'],
  ['WISHLIST_REMOVE', 'Bỏ khỏi yêu thích'],
];

const VALID_PRESETS = new Set(['7', '30', '90', 'custom']);
const VALID_TIMEZONES = [
  ['UTC', 'UTC'],
  ['Asia/Ho_Chi_Minh', 'Việt Nam (Asia/Ho_Chi_Minh)'],
];
const VALID_TZ_SET = new Set(VALID_TIMEZONES.map(([id]) => id));
const VALID_BEHAVIOR_DAYS = new Set([7, 30, 90]);

function buildSalesPresetWindow(preset, anchorIso) {
  if (preset === '30' || preset === 'custom') return { from: undefined, to: undefined };
  const days = preset === '7' ? 7 : 90;
  const end = new Date(anchorIso);
  const start = new Date(end);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: start.toISOString(), to: end.toISOString() };
}

function formatGrowthPct(raw) {
  if (raw === null || raw === undefined) return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}%`;
}

function growthTone(raw, { invert = false } = {}) {
  if (raw === null || raw === undefined) return 'neutral';
  const num = Number(raw);
  if (!Number.isFinite(num) || num === 0) return 'neutral';
  const positive = invert ? num < 0 : num > 0;
  return positive ? 'success' : 'warning';
}

function formatSharePct(raw) {
  if (raw === null || raw === undefined) return '—';
  const num = Number(raw);
  if (!Number.isFinite(num)) return String(raw);
  return `${num.toFixed(2)}%`;
}

function triggerCsvDownload(text, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename || 'sales-statistics.csv';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function SalesStatisticsSection({
  params,
  update,
  updateMany,
  size,
  requestedPage,
  invalidPage,
  invalidOffset,
  clear,
  anchorIso,
  onRefreshAnchor,
}) {
  const { generation } = useAuth();
  const { notify } = useLiveAdmin();
  const location = useLocation();

  const rawPreset = params.get('preset') || '30';
  const preset = VALID_PRESETS.has(rawPreset) ? rawPreset : '30';
  const customFrom = params.get('from') || '';
  const customTo = params.get('to') || '';
  const rawTz = params.get('tz') || 'UTC';
  const timezone = VALID_TZ_SET.has(rawTz) ? rawTz : 'UTC';
  const compare = params.get('compare') !== 'false';

  const q = (params.get('q') || '').trim();
  const rawCategory = params.get('category') || '';
  const categoryId = isValidUuid(rawCategory) ? rawCategory : '';
  const sort = params.get('sort') === 'value' ? 'value' : 'units';

  const search = useUrlSyncedInput(
    q,
    (nextQ) => update('q', nextQ),
    { navigationKey: `${location.key}|${location.search}` },
  );

  const handleClearProductFilters = () => {
    search.reset();
    updateMany({ q: '', category: '', sort: '', page: '' });
  };

  const handlePresetChange = (nextPreset) => {
    if (nextPreset === '7' || nextPreset === '90') {
      onRefreshAnchor();
    }
    updateMany({
      preset: nextPreset === '30' ? '' : nextPreset,
      ...(nextPreset !== 'custom' ? { from: '', to: '' } : {}),
      page: '',
    });
  };

  const customIncomplete = preset === 'custom' && (!customFrom || !customTo);
  const customInvalidOrder =
    preset === 'custom' && Boolean(customFrom && customTo && customFrom > customTo);
  const customDaySpan =
    preset === 'custom' && customFrom && customTo && !customInvalidOrder
      ? utcCalendarDaysBetween(customFrom, customTo)
      : null;
  const customTooLong = preset === 'custom' && customDaySpan !== null && customDaySpan >= 366;

  const presetWindow = buildSalesPresetWindow(preset, anchorIso);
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
  const hasRangeBlock =
    customIncomplete || customInvalidOrder || customTooLong || customInvalidDate;
  const hasPageError = invalidPage || invalidOffset;
  const hasValidationBlock = hasRangeBlock || invalidQuery || hasPageError;

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'all', generation],
    queryFn: ({ signal }) => listAllAdminTaxonomy(listAdminCategories, { sort: 'name,asc', signal }),
    staleTime: 60 * 1000,
    retry: false,
  });

  const queryParams = {
    from: fromIso,
    to: toIso,
    page: requestedPage - 1,
    size,
    sort,
    categoryId: categoryId || undefined,
    q,
    timezone,
    compare,
  };

  const salesQuery = useQuery({
    queryKey: ['admin', 'sales', 'statistics', generation, { preset, ...queryParams }],
    queryFn: ({ signal }) => getAdminSalesStatistics(queryParams, { signal }),
    enabled: !hasValidationBlock,
    retry: false,
  });

  const exportMutation = useMutation({
    mutationFn: () => exportAdminSalesStatisticsCsv(queryParams),
    onSuccess: ({ text, filename }) => {
      triggerCsvDownload(text, filename);
      notify(`Đã xuất báo cáo CSV (${filename}).`);
    },
  });

  const handleRefresh = () => {
    if (preset === '7' || preset === '90') {
      onRefreshAnchor();
    } else {
      salesQuery.refetch();
    }
  };

  const data = salesQuery.data;
  const summary = data?.summary;
  const refundSummary = data?.refundSummary;
  const paymentBreakdown = data?.paymentBreakdown || [];
  const statusBreakdown = data?.statusBreakdown || [];
  const growth = data?.comparison?.growthPct || null;
  const dailyTrend = data?.dailyTrend || [];
  const topProducts = data?.topProducts;
  const productRows = topProducts?.items || [];
  const totalElements = topProducts?.totalElements ?? 0;
  const maxDailyValue = Math.max(
    1,
    ...dailyTrend.map((d) => Number(d.netRevenue?.amount ?? d.completedOrderValue?.amount) || 0),
  );
  const hasProductFilters = Boolean(q || search.value || categoryId || sort !== 'units');
  const showPagination =
    !hasValidationBlock && !salesQuery.error && (totalElements > 0 || requestedPage > 1);
  const periodTimezone = data?.period?.timezone || timezone;
  const showLoading = !hasValidationBlock && !salesQuery.error && salesQuery.isFetching && !data;

  return (
    <>
      <Panel
        title="Kỳ báo cáo doanh số"
        description={
          data?.period && !hasValidationBlock
            ? `${formatDateTime(data.period.from, { timeZone: periodTimezone })} – ${formatDateTime(data.period.to, { timeZone: periodTimezone })} (${periodTimezone})`
            : 'Chọn khoảng thời gian, múi giờ hiển thị và tùy chọn so sánh kỳ trước (tối đa 366 ngày).'
        }
        actions={
          <div className="admin-actions">
            <Button
              size="compact"
              emphasis="outline"
              loading={exportMutation.isPending}
              disabled={hasValidationBlock || salesQuery.isPending || exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
            >
              Xuất CSV
            </Button>
            <Button
              size="compact"
              emphasis="outline"
              onClick={handleRefresh}
              disabled={salesQuery.isFetching || hasValidationBlock}
            >
              {salesQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
            </Button>
          </div>
        }
      >
        <div className="admin-tabs" aria-label="Chọn khoảng thời gian doanh số">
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

        <div className="admin-toolbar">
          {preset === 'custom' && (
            <>
              <label>
                Từ ngày (UTC){' '}
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={customFrom}
                  onChange={(e) => updateMany({ from: e.target.value, page: '' })}
                />
              </label>
              <label>
                Đến ngày (UTC){' '}
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={customTo}
                  onChange={(e) => updateMany({ to: e.target.value, page: '' })}
                />
              </label>
            </>
          )}
          <label>
            Múi giờ{' '}
            <select
              aria-label="Múi giờ thống kê"
              value={timezone}
              onChange={(e) => update('tz', e.target.value === 'UTC' ? '' : e.target.value)}
            >
              {VALID_TIMEZONES.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => update('compare', e.target.checked ? '' : 'false')}
            />
            <span>So sánh kỳ trước</span>
          </label>
          {(preset !== '30' || timezone !== 'UTC' || !compare) && (
            <Button
              size="compact"
              emphasis="outline"
              onClick={() => {
                search.reset();
                clear();
              }}
            >
              Đặt lại mặc định
            </Button>
          )}
        </div>

        {customIncomplete && (
          <p className="admin-helper">
            Vui lòng chọn đầy đủ cả ngày bắt đầu và ngày kết thúc để xem báo cáo.
          </p>
        )}
        {customInvalidOrder && <Alert>Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</Alert>}
        {customTooLong && (
          <Alert>Khoảng thời gian tùy chọn không được vượt quá 366 ngày (UTC).</Alert>
        )}
        {customInvalidDate && (
          <Alert>Ngày bắt đầu hoặc ngày kết thúc không hợp lệ (hỗ trợ năm 0001–9999).</Alert>
        )}
        {exportMutation.error && <AdminErrorAlert error={exportMutation.error} />}
      </Panel>

      {!hasValidationBlock && salesQuery.error && (
        <AdminErrorAlert
          error={salesQuery.error}
          onReload={handleRefresh}
          onRetry={handleRefresh}
        />
      )}

      {showLoading && (
        <div className="admin-loading" role="status">Đang tải thống kê doanh số…</div>
      )}

      {!hasValidationBlock && !salesQuery.error && data && summary && (
        <>
          <div className="admin-metrics">
            <div>
              <span>Doanh thu thuần (chưa gồm ship)</span>
              <strong>{money(summary.netRevenue?.amount)}</strong>
              <small>
                {formatGrowthPct(growth?.netRevenuePct) ? (
                  <Badge tone={growthTone(growth.netRevenuePct)}>
                    {formatGrowthPct(growth.netRevenuePct)} vs kỳ trước
                  </Badge>
                ) : (
                  `Cập nhật ${formatDateTime(data.asOf)}`
                )}
              </small>
            </div>
            <div>
              <span>Giá trị đơn hoàn tất (gồm ship)</span>
              <strong>{money(summary.completedOrderValue?.amount)}</strong>
              <small>
                GMV: {money(summary.grossMerchandiseValue?.amount)} · Giảm giá: {money(summary.voucherDiscountTotal?.amount)}
              </small>
            </div>
            <div>
              <span>Giá trị đơn trung bình (AOV)</span>
              <strong>
                {summary.averageOrderValue ? money(summary.averageOrderValue.amount) : '—'}
              </strong>
              <small>
                {formatGrowthPct(growth?.averageOrderValuePct) ? (
                  <Badge tone={growthTone(growth.averageOrderValuePct)}>
                    {formatGrowthPct(growth.averageOrderValuePct)} vs kỳ trước
                  </Badge>
                ) : (
                  `Phí ship: ${money(summary.shippingFeeTotal?.amount)}`
                )}
              </small>
            </div>
            <div>
              <span>Tiền mặt / Điểm đã chi</span>
              <strong>{money(summary.cashRevenue?.amount)}</strong>
              <small>
                Điểm quy đổi: {money(summary.pointsRedeemedRevenue?.amount)}
              </small>
            </div>
            <div>
              <span>Tổng đơn đã đặt</span>
              <strong>{formatInteger(summary.ordersPlaced ?? 0)}</strong>
              <small>
                {formatGrowthPct(growth?.ordersPlacedPct) ? (
                  <Badge tone={growthTone(growth.ordersPlacedPct)}>
                    {formatGrowthPct(growth.ordersPlacedPct)}
                  </Badge>
                ) : (
                  'Trong kỳ'
                )}
              </small>
            </div>
            <div>
              <span>Đơn hoàn tất</span>
              <strong>{formatInteger(summary.completedOrders ?? 0)}</strong>
              <small>
                {formatGrowthPct(growth?.completedOrdersPct) ? (
                  <Badge tone={growthTone(growth.completedOrdersPct)}>
                    {formatGrowthPct(growth.completedOrdersPct)}
                  </Badge>
                ) : (
                  'Đóng góp doanh thu'
                )}
              </small>
            </div>
            <div>
              <span>Đơn đã hủy</span>
              <strong>{formatInteger(summary.cancelledOrders ?? 0)}</strong>
              <small>
                {formatGrowthPct(growth?.cancelledOrdersPct) ? (
                  <Badge tone={growthTone(growth.cancelledOrdersPct, { invert: true })}>
                    {formatGrowthPct(growth.cancelledOrdersPct)}
                  </Badge>
                ) : (
                  'Trong kỳ'
                )}
              </small>
            </div>
            <div>
              <span>Sản phẩm đã bán</span>
              <strong>{formatInteger(summary.completedUnitsSold ?? 0)}</strong>
              <small>
                {formatGrowthPct(growth?.completedUnitsSoldPct) ? (
                  <Badge tone={growthTone(growth.completedUnitsSoldPct)}>
                    {formatGrowthPct(growth.completedUnitsSoldPct)}
                  </Badge>
                ) : (
                  'Tổng số lượng'
                )}
              </small>
            </div>
          </div>

          <div className="admin-split admin-split--equal">
            <Panel title="Phân bổ theo trạng thái đơn">
              <AdminTable
                label="Phân bổ theo trạng thái đơn"
                columns={[
                  { label: 'Trạng thái' },
                  { label: 'Số đơn' },
                  { label: 'Tổng thanh toán' },
                  { label: 'Hàng hóa thuần' },
                ]}
              >
                {statusBreakdown.map((row) => (
                  <tr key={row.status}>
                    <td>
                      <Badge tone={ORDER_STATUS_TONES[row.status] || 'neutral'}>
                        {ORDER_STATUS_LABELS[row.status] || row.status}
                      </Badge>
                    </td>
                    <td><strong>{formatInteger(row.orderCount ?? 0)}</strong></td>
                    <td>{money(row.payableTotal?.amount)}</td>
                    <td>{money(row.netMerchandiseTotal?.amount)}</td>
                  </tr>
                ))}
              </AdminTable>
            </Panel>

            <Panel title="Phương thức thanh toán & Hoàn điểm">
              {paymentBreakdown.length === 0 ? (
                <p className="admin-helper">Chưa có đơn hoàn tất theo phương thức thanh toán trong kỳ.</p>
              ) : (
                <AdminTable
                  label="Phân bổ theo phương thức thanh toán"
                  columns={[
                    { label: 'Phương thức' },
                    { label: 'Đơn hoàn tất' },
                    { label: 'Doanh thu thuần' },
                    { label: 'Giá trị đơn' },
                  ]}
                >
                  {paymentBreakdown.map((pm) => (
                    <tr key={pm.methodCode}>
                      <td>
                        <strong>{PAYMENT_METHOD_LABELS[pm.methodCode] || pm.methodCode}</strong>
                      </td>
                      <td>{formatInteger(pm.completedOrders ?? 0)}</td>
                      <td>{money(pm.netRevenue?.amount)}</td>
                      <td><strong>{money(pm.completedOrderValue?.amount)}</strong></td>
                    </tr>
                  ))}
                </AdminTable>
              )}

              {refundSummary && (
                <dl className="admin-key-values" style={{ marginTop: 16 }}>
                  <div>
                    <dt>Hoàn điểm hủy đơn ({formatInteger(refundSummary.orderRefundCount ?? 0)} lượt)</dt>
                    <dd>{money(refundSummary.orderRefundAmount?.amount)}</dd>
                  </div>
                  <div>
                    <dt>Bồi hoàn thanh toán ({formatInteger(refundSummary.paymentCreditCount ?? 0)} lượt)</dt>
                    <dd>{money(refundSummary.paymentCreditAmount?.amount)}</dd>
                  </div>
                  <div>
                    <dt>Rút tiền mặt tại cửa hàng ({formatInteger(refundSummary.cashOutCount ?? 0)} lượt)</dt>
                    <dd>{money(refundSummary.cashOutAmount?.amount)}</dd>
                  </div>
                </dl>
              )}
            </Panel>
          </div>

          <Panel
            title={`Xu hướng doanh thu theo ngày (${periodTimezone})`}
            description="Đơn vị: VND (thanh đo theo doanh thu thuần của các đơn hoàn tất; cuộn dọc khi khoảng ngày dài)."
          >
            {dailyTrend.length === 0 ? (
              <Empty
                title="Chưa có dữ liệu theo ngày"
                description="Không có đơn hoàn tất trong khoảng thời gian đã chọn."
              />
            ) : (
              <div className="admin-trends">
                {dailyTrend.map((day) => {
                  const amount =
                    Number(day.netRevenue?.amount ?? day.completedOrderValue?.amount) || 0;
                  return (
                    <div key={day.date}>
                      <span>{day.date}</span>
                      <meter
                        aria-label={`Doanh thu ngày ${day.date}`}
                        value={amount}
                        min="0"
                        max={maxDailyValue}
                      />
                      <strong>
                        {money(day.netRevenue?.amount ?? day.completedOrderValue?.amount)} ·{' '}
                        {formatInteger(day.completedOrders ?? 0)} đơn ({formatInteger(day.unitsSold ?? 0)} sp)
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </>
      )}

      <Panel
        title="Top sản phẩm bán chạy"
        description={
          !hasValidationBlock && Number(data?.unlinkedProducts?.unitsSold) > 0
            ? `Bao gồm ${formatInteger(data.unlinkedProducts.unitsSold)} sản phẩm không còn liên kết (${money(data.unlinkedProducts.merchandiseSalesValue?.amount)}${data.unlinkedProducts.revenueContributionPct != null ? ` · ${formatSharePct(data.unlinkedProducts.revenueContributionPct)}` : ''}).`
            : undefined
        }
        actions={
          !hasValidationBlock ? (
            <Badge tone="brand">{formatInteger(totalElements)} sản phẩm</Badge>
          ) : null
        }
      >
        <div className="admin-toolbar">
          <input
            className="admin-search-input"
            aria-label="Tìm sản phẩm bán chạy"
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
            aria-label="Lọc danh mục"
            value={categoryId}
            onChange={(e) => update('category', e.target.value)}
          >
            <option value="">Tất cả danh mục</option>
            {(categoriesQuery.data?.items || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => update('sort', e.target.value)}
          >
            <option value="units">Theo số lượng bán</option>
            <option value="value">Theo doanh số</option>
          </select>
          {hasProductFilters && (
            <Button size="compact" emphasis="outline" onClick={handleClearProductFilters}>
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

        {!hasValidationBlock && !salesQuery.error && data && (
          productRows.length === 0 ? (
            <Empty
              title={
                requestedPage > 1 && totalElements > 0
                  ? 'Trang này không còn sản phẩm'
                  : 'Chưa có sản phẩm bán được'
              }
              description="Thử từ khóa khác hoặc mở rộng khoảng ngày."
            >
              <div className="admin-actions">
                {requestedPage > 1 && (
                  <Button size="compact" onClick={() => update('page', '')}>
                    Quay về trang 1
                  </Button>
                )}
                {hasProductFilters && (
                  <Button size="compact" emphasis="outline" onClick={handleClearProductFilters}>
                    Xóa bộ lọc
                  </Button>
                )}
              </div>
            </Empty>
          ) : (
            <AdminTable
              label="Sản phẩm đóng góp doanh thu"
              columns={[
                { label: 'Sản phẩm / SKU' },
                { label: 'Trạng thái' },
                { label: 'Tồn kho' },
                { label: 'Đã bán' },
                { label: 'Doanh số hàng hóa' },
                { label: 'Tỷ trọng' },
              ]}
            >
              {productRows.map((item, idx) => (
                <tr key={item.productId || `${item.productNameSnapshot}-${idx}`}>
                  <td>
                    {item.productId ? (
                      <Link className="admin-text-link" to={`/admin/products/${item.productId}/edit`}>
                        {item.productNameSnapshot}
                      </Link>
                    ) : (
                      <span>{item.productNameSnapshot}</span>
                    )}
                    {item.primarySku && (
                      <small className="admin-block-muted">{item.primarySku}</small>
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
                  <td>{formatSharePct(item.revenueContributionPct)}</td>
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

function BehaviorOverviewSection({ days, onDaysChange }) {
  const { generation } = useAuth();

  const overviewQuery = useQuery({
    queryKey: ['admin', 'behavior', 'overview', days, generation],
    queryFn: ({ signal }) => getAdminBehaviorOverview(days, { signal }),
    retry: false,
  });

  const data = overviewQuery.data;
  const counts = data?.counts || {};
  const viewed = data?.mostViewedProducts || [];
  const clicked = data?.mostClickedProducts || [];
  const searches = data?.popularSearchTerms || [];
  const maxSearchCount = Math.max(1, ...searches.map((s) => s.count || 0));

  return (
    <>
      <Panel
        title="Khoảng thời gian thống kê hành vi"
        actions={
          <div className="admin-actions">
            <div className="admin-tabs" style={{ marginBottom: 0 }} aria-label="Chọn khoảng thời gian hành vi">
              {[7, 30, 90].map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={days === option}
                  onClick={() => onDaysChange(option)}
                >
                  {option} ngày qua
                </button>
              ))}
            </div>
            <Button
              size="compact"
              emphasis="outline"
              onClick={() => overviewQuery.refetch()}
              disabled={overviewQuery.isFetching}
            >
              {overviewQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
            </Button>
          </div>
        }
      >
        {data && (
          <p className="admin-helper" style={{ margin: 0 }}>
            {formatDateTime(data.from)} – {formatDateTime(data.to)} ({data.days} ngày)
          </p>
        )}
      </Panel>

      {overviewQuery.error && (
        <AdminErrorAlert
          error={overviewQuery.error}
          onReload={() => overviewQuery.refetch()}
          onRetry={() => overviewQuery.refetch()}
        />
      )}

      {!overviewQuery.error && (
        overviewQuery.isPending ? (
          <div className="admin-loading" role="status">Đang tải thống kê hành vi…</div>
        ) : data ? (
          <>
            <Panel title="Tổng hợp sự kiện" actions={<Badge tone="brand">{data.days} ngày</Badge>}>
              <div className="admin-metrics">
                {EVENT_LABELS.map(([key, label]) => (
                  <div key={key}>
                    <span>{label}</span>
                    <strong>{formatInteger(counts[key] ?? 0)}</strong>
                    <small>{key}</small>
                  </div>
                ))}
              </div>
            </Panel>

            <div className="admin-split admin-split--equal">
              <Panel title="Top sản phẩm được xem nhiều">
                {viewed.length === 0 ? (
                  <Empty title="Chưa có dữ liệu lượt xem" description="Chưa ghi nhận lượt xem sản phẩm trong khoảng thời gian này." />
                ) : (
                  <AdminTable
                    label="Sản phẩm xem nhiều"
                    columns={[{ label: 'Mã sản phẩm (UUID)' }, { label: 'Lượt xem' }]}
                  >
                    {viewed.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <Link className="admin-text-link" to={`/admin/products/${item.productId}/edit`}>
                            {item.productId}
                          </Link>
                        </td>
                        <td><strong>{formatInteger(item.count)}</strong></td>
                      </tr>
                    ))}
                  </AdminTable>
                )}
              </Panel>

              <Panel title="Top sản phẩm được nhấp nhiều">
                {clicked.length === 0 ? (
                  <Empty title="Chưa có dữ liệu lượt nhấp" description="Chưa ghi nhận lượt nhấp sản phẩm trong khoảng thời gian này." />
                ) : (
                  <AdminTable
                    label="Sản phẩm nhấp nhiều"
                    columns={[{ label: 'Mã sản phẩm (UUID)' }, { label: 'Lượt nhấp' }]}
                  >
                    {clicked.map((item) => (
                      <tr key={item.productId}>
                        <td>
                          <Link className="admin-text-link" to={`/admin/products/${item.productId}/edit`}>
                            {item.productId}
                          </Link>
                        </td>
                        <td><strong>{formatInteger(item.count)}</strong></td>
                      </tr>
                    ))}
                  </AdminTable>
                )}
              </Panel>
            </div>

            <Panel
              title="Từ khóa tìm kiếm phổ biến"
              description="Chỉ hiển thị từ khóa chuẩn hóa có ít nhất 3 khách hàng khác nhau tìm kiếm."
            >
              {searches.length === 0 ? (
                <Empty title="Chưa có từ khóa đủ ngưỡng" description="Chưa có từ khóa tìm kiếm đạt ngưỡng ẩn danh từ 3 khách hàng trở lên." />
              ) : (
                <div className="admin-trends">
                  {searches.map((term) => (
                    <div key={term.query}>
                      <span>{term.query}</span>
                      <meter aria-label={`Tìm kiếm ${term.query}`} value={term.count} min="0" max={maxSearchCount} />
                      <strong>{formatInteger(term.count)} lượt</strong>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </>
        ) : null
      )}
    </>
  );
}

export default function LiveStatisticsScreen() {
  const { params, update, updateMany, size, requestedPage, invalidPage, invalidOffset, clear } =
    useListState({ maxOffset: 10_000 });
  const [anchorIso, setAnchorIso] = useState(() => new Date().toISOString());

  const tab = params.get('tab') === 'behavior' ? 'behavior' : 'sales';
  const rawDays = Number(params.get('days'));
  const behaviorDays = VALID_BEHAVIOR_DAYS.has(rawDays) ? rawDays : 7;

  return (
    <>
      <PageHeading
        title="Thống kê & Phân tích"
        description="Theo dõi doanh số chi tiết, so sánh kỳ trước, xuất báo cáo CSV và phân tích hành vi người dùng."
      >
        <Link className="admin-link-button admin-link-button--outline" to="/admin/products/overview">
          Tổng quan sản phẩm
        </Link>
      </PageHeading>

      <div className="admin-tabs" aria-label="Chuyển loại thống kê">
        <button
          type="button"
          aria-pressed={tab === 'sales'}
          onClick={() => update('tab', '')}
        >
          Doanh số & Đơn hàng
        </button>
        <button
          type="button"
          aria-pressed={tab === 'behavior'}
          onClick={() => update('tab', 'behavior')}
        >
          Hành vi người dùng
        </button>
      </div>

      {tab === 'sales' ? (
        <SalesStatisticsSection
          params={params}
          update={update}
          updateMany={updateMany}
          size={size}
          requestedPage={requestedPage}
          invalidPage={invalidPage}
          invalidOffset={invalidOffset}
          clear={clear}
          anchorIso={anchorIso}
          onRefreshAnchor={() => setAnchorIso(new Date().toISOString())}
        />
      ) : (
        <BehaviorOverviewSection
          days={behaviorDays}
          onDaysChange={(nextDays) => update('days', nextDays === 7 ? '' : String(nextDays))}
        />
      )}
    </>
  );
}
