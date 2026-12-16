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

function buildFallbackCsvFilename({ from, to } = {}) {
  const fromDay = typeof from === 'string' && from.length >= 10 ? from.slice(0, 10) : '';
  const toDay = typeof to === 'string' && to.length >= 10 ? to.slice(0, 10) : '';
  if (fromDay && toDay) return `sales-statistics-${fromDay}-to-${toDay}.csv`;
  const today = new Date().toISOString().slice(0, 10);
  return `sales-statistics-${today}.csv`;
}

export const getAdminSalesOverview = (args = {}, options) =>
  api.get(OVERVIEW_BASE, buildCommonParams(args), options);

export const getAdminSalesStatistics = (args = {}, options) =>
  api.get(STATISTICS_BASE, buildStatisticsParams(args), options);

export const exportAdminSalesStatisticsCsv = async (args = {}, options) => {
  const { data, headers } = await api.get(EXPORT_BASE, buildStatisticsParams(args), {
    ...options,
    responseType: 'text',
    withHeaders: true,
  });
  const disposition = headers?.get?.('Content-Disposition') || headers?.get?.('content-disposition');
  const filename = parseFilenameFromDisposition(disposition) || buildFallbackCsvFilename(args);
  return { text: data ?? '', filename };
};
