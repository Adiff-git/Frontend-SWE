import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import Button from '../../../components/Button';
import { getAdminBehaviorOverview } from '../../../api/adminBehavior';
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

const EVENT_LABELS = [
  ['PRODUCT_VIEW', 'Lượt xem sản phẩm'],
  ['PRODUCT_CLICK', 'Lượt nhấp sản phẩm'],
  ['SEARCH', 'Lượt tìm kiếm'],
  ['WISHLIST_ADD', 'Thêm vào yêu thích'],
  ['WISHLIST_REMOVE', 'Bỏ khỏi yêu thích'],
];

function buildSalesPresetWindow(preset, anchorIso) {
  if (preset === '30' || preset === 'custom') return { from: undefined, to: undefined };
  const days = preset === '7' ? 7 : 90;
  const end = new Date(anchorIso);
  const start = new Date(end);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: start.toISOString(), to: end.toISOString() };
}

function SalesOverviewSection({
  preset,
  anchorIso,
  customFrom,
  customTo,
  onPresetChange,
  onCustomDateChange,
  onRefreshAnchor,
}) {
  const { generation } = useAuth();
  const location = useLocation();
  const { params, update, size, requestedPage, invalidPage, invalidOffset, clear } = useListState({
    maxOffset: 10_000,
  });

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
      'statistics',
      generation,
      { fromIso, toIso, page: requestedPage - 1, size, sort, categoryId, q },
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

  const handleRefresh = () => {
    if (preset === '7' || preset === '90') {
      onRefreshAnchor();
    } else {
      salesQuery.refetch();
    }
  };

  const data = salesQuery.data;
  const dailyTrend = data?.dailyTrend || [];
  const topProducts = data?.topProducts;
  const productRows = topProducts?.items || [];
  const totalElements = topProducts?.totalElements ?? 0;
  const maxDailyValue = Math.max(1, ...dailyTrend.map((d) => Number(d.completedOrderValue?.amount) || 0));
  const hasFilters = Boolean(q || search.value || categoryId || sort !== 'units');
  const showPagination = !hasValidationBlock && !salesQuery.error && (totalElements > 0 || requestedPage > 1);
  const periodTimezone = data?.period?.timezone || 'UTC';
  const showLoading = !hasValidationBlock && !salesQuery.error && salesQuery.isFetching && !data;

  return (
    <>
      <Panel
        title="Kỳ báo cáo doanh số"
        description={
          data?.period && !hasValidationBlock
            ? `${formatDateTime(data.period.from, { timeZone: periodTimezone })} – ${formatDateTime(data.period.to, { timeZone: periodTimezone })} (${periodTimezone})`
            : 'Chọn khoảng thời gian tổng hợp đơn hàng và doanh thu (mốc ngày theo UTC, tối đa 366 ngày).'
        }
        actions={
          <Button
            size="compact"
            emphasis="outline"
            onClick={handleRefresh}
            disabled={salesQuery.isFetching || hasValidationBlock}
          >
            {salesQuery.isFetching ? 'Đang tải…' : 'Làm mới'}
          </Button>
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
              onClick={() => {
                onPresetChange(key);
                if (requestedPage > 1) update('page', '');
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="admin-toolbar">
            <label>
              Từ ngày (UTC){' '}
              <input
                type="date"
                aria-label="Từ ngày"
                value={customFrom}
                onChange={(e) => {
                  onCustomDateChange('from', e.target.value);
                  if (requestedPage > 1) update('page', '');
                }}
              />
            </label>
            <label>
              Đến ngày (UTC){' '}
              <input
                type="date"
                aria-label="Đến ngày"
                value={customTo}
                onChange={(e) => {
                  onCustomDateChange('to', e.target.value);
                  if (requestedPage > 1) update('page', '');
                }}
              />
            </label>
          </div>
        )}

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
      </Panel>

      {salesQuery.error && (
        <AdminErrorAlert
          error={salesQuery.error}
          onReload={handleRefresh}
          onRetry={handleRefresh}
        />
      )}

      {showLoading && (
        <div className="admin-loading" role="status">Đang tải thống kê doanh số…</div>
      )}

      {!hasValidationBlock && !salesQuery.error && data && (
        <>
          <div className="admin-metrics">
            <div>
              <span>Doanh thu đơn hoàn tất</span>
              <strong>{money(data.completedOrderValue?.amount)}</strong>
              <small>Cập nhật {formatDateTime(data.asOf)}</small>
            </div>
            <div>
              <span>Tổng đơn đã đặt</span>
              <strong>{formatInteger(data.ordersPlaced ?? 0)}</strong>
              <small>Trong kỳ</small>
            </div>
            <div>
              <span>Đơn hoàn tất</span>
              <strong>{formatInteger(data.completedOrders ?? 0)}</strong>
              <small>Đóng góp doanh thu</small>
            </div>
            <div>
              <span>Đơn đã hủy</span>
              <strong>{formatInteger(data.cancelledOrders ?? 0)}</strong>
              <small>Trong kỳ</small>
            </div>
            <div>
              <span>Sản phẩm đã bán</span>
              <strong>{formatInteger(data.completedUnitsSold ?? 0)}</strong>
              <small>Tổng số lượng</small>
            </div>
          </div>

          <Panel
            title="Xu hướng doanh thu theo ngày (UTC)"
            description="Đơn vị: VND (tính trên các đơn hoàn tất)."
          >
            {dailyTrend.length === 0 ? (
              <Empty
                title="Chưa có dữ liệu theo ngày"
                description="Không có đơn hoàn tất trong khoảng thời gian đã chọn."
              />
            ) : (
              <div className="admin-trends">
                {dailyTrend.map((day) => {
                  const amount = Number(day.completedOrderValue?.amount) || 0;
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
                        {money(day.completedOrderValue?.amount)} · {day.completedOrders} đơn ({day.unitsSold} sp)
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
          Number(data?.unlinkedProducts?.unitsSold) > 0
            ? `Bao gồm ${data.unlinkedProducts.unitsSold} sản phẩm không còn liên kết (${money(data.unlinkedProducts.merchandiseSalesValue?.amount)}).`
            : undefined
        }
        actions={<Badge tone="brand">{totalElements} sản phẩm</Badge>}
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

        {!hasValidationBlock && !salesQuery.error && data && (
          productRows.length === 0 ? (
            <Empty
              title={requestedPage > 1 && totalElements > 0 ? 'Trang này không còn sản phẩm' : 'Chưa có sản phẩm bán được'}
              description="Thử từ khóa khác hoặc mở rộng khoảng ngày."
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
              label="Sản phẩm đóng góp doanh thu"
              columns={[
                { label: 'Sản phẩm' },
                { label: 'Trạng thái' },
                { label: 'Tồn kho' },
                { label: 'Đã bán' },
                { label: 'Doanh số hàng hóa' },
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
                  <td>{item.onHand ?? '—'}</td>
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
                    <strong>{new Intl.NumberFormat('vi-VN').format(counts[key] ?? 0)}</strong>
                    <small>{key}</small>
                  </div>
                ))}
              </div>
            </Panel>

            <div className="admin-split" style={{ gridTemplateColumns: '1fr 1fr' }}>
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
                        <td><strong>{new Intl.NumberFormat('vi-VN').format(item.count)}</strong></td>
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
                        <td><strong>{new Intl.NumberFormat('vi-VN').format(item.count)}</strong></td>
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
                      <strong>{new Intl.NumberFormat('vi-VN').format(term.count)} lượt</strong>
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
  const [tab, setTab] = useState('sales');
  const [preset, setPreset] = useState('30');
  const [anchorIso, setAnchorIso] = useState(() => new Date().toISOString());
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [behaviorDays, setBehaviorDays] = useState(7);

  const handlePresetChange = (nextPreset) => {
    setPreset(nextPreset);
    if (nextPreset === '7' || nextPreset === '90') {
      setAnchorIso(new Date().toISOString());
    }
  };

  const handleCustomDateChange = (which, value) => {
    if (which === 'from') setCustomFrom(value);
    else setCustomTo(value);
  };

  return (
    <>
      <PageHeading
        title="Thống kê & Phân tích"
        description="Theo dõi doanh số bán hàng, hiệu suất sản phẩm và hành vi người dùng."
      >
        <Link className="admin-link-button admin-link-button--outline" to="/admin/products/overview">
          Tổng quan sản phẩm
        </Link>
      </PageHeading>

      <div className="admin-tabs" aria-label="Chuyển loại thống kê">
        <button type="button" aria-pressed={tab === 'sales'} onClick={() => setTab('sales')}>
          Doanh số & Đơn hàng
        </button>
        <button type="button" aria-pressed={tab === 'behavior'} onClick={() => setTab('behavior')}>
          Hành vi người dùng
        </button>
      </div>

      {tab === 'sales' ? (
        <SalesOverviewSection
          preset={preset}
          anchorIso={anchorIso}
          customFrom={customFrom}
          customTo={customTo}
          onPresetChange={handlePresetChange}
          onCustomDateChange={handleCustomDateChange}
          onRefreshAnchor={() => setAnchorIso(new Date().toISOString())}
        />
      ) : (
        <BehaviorOverviewSection days={behaviorDays} onDaysChange={setBehaviorDays} />
      )}
    </>
  );
}
