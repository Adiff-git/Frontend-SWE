import { api } from './client.js';

const OVERVIEW_BASE = '/api/admin/sales/overview';
const STATISTICS_BASE = '/api/admin/sales/statistics';
const EXPORT_BASE = '/api/admin/sales/statistics/export';

function cleanText(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function buildCommonParams({ from, to, page = 0, size = 20, sort = 'units', categoryId, q } = {}) {
  const cleanFrom = cleanText(from);
  const cleanTo = cleanText(to);
  return {
    page,
    size,
    sort: sort === 'value' ? 'value' : 'units',
    categoryId: cleanText(categoryId),
    q: cleanText(q),
    ...(cleanFrom && cleanTo ? { from: cleanFrom, to: cleanTo } : {}),
  };
}

function buildStatisticsParams(args = {}) {
  const params = buildCommonParams(args);
  const tz = cleanText(args.timezone);
  if (tz) params.timezone = tz;
  if (typeof args.compare === 'boolean') {
    params.compare = args.compare ? 'true' : 'false';
  }
  return params;
}

function parseFilenameFromDisposition(headerValue) {
  if (!headerValue) return null;
  const utf8Match = /filename\*=UTF-8''([^;\s]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const plainMatch = /filename="?([^";\r\n]+)"?/i.exec(headerValue);
  return plainMatch?.[1]?.trim() || null;
}

function formatLocalDateInZone(date, timezone) {
  const tz = cleanText(timezone) || 'UTC';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function buildFallbackCsvFilename({ from, to, timezone } = {}) {
  const fromMs = typeof from === 'string' ? Date.parse(from) : NaN;
  const toMs = typeof to === 'string' ? Date.parse(to) : NaN;
  if (Number.isFinite(fromMs) && Number.isFinite(toMs)) {
    const fromDay = formatLocalDateInZone(new Date(fromMs), timezone);
    // `to` is an exclusive upper bound; match AdminSalesController's `to.minusNanos(1)` inclusive end date.
    const inclusiveEndMs = toMs > fromMs ? toMs - 1 : toMs;
    const toDay = formatLocalDateInZone(new Date(inclusiveEndMs), timezone);
    return `sales-statistics-${fromDay}-to-${toDay}.csv`;
  }
  const today = formatLocalDateInZone(new Date(), timezone);
  return `sales-statistics-${today}.csv`;
}

export const getAdminSalesOverview = (args = {}, options) =>
  api.get(OVERVIEW_BASE, buildCommonParams(args), options);

export const getAdminSalesStatistics = (args = {}, options) =>
  api.get(STATISTICS_BASE, buildStatisticsParams(args), options);

export const exportAdminSalesStatisticsCsv = async (args = {}, options) => {
  const { data, headers } = await api.get(EXPORT_BASE, buildStatisticsParams(args), {
    ...options,
    responseType: 'blob',
    withHeaders: true,
  });
  const disposition = headers?.get?.('Content-Disposition') || headers?.get?.('content-disposition');
  const filename = parseFilenameFromDisposition(disposition) || buildFallbackCsvFilename(args);
  return { blob: data, filename };
};
