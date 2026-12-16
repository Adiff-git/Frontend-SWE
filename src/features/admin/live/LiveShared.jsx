import { Link } from 'react-router-dom';
import Button from '../../../components/Button';
import { formatAdminError } from '../adminErrors';

export function AdminErrorAlert({ error, onReload, onRetry, reloadLabel, retryLabel }) {
  if (!error) return null;
  const parsed = typeof error === 'string' ? { message: error, details: [], isStale: false } : formatAdminError(error);
  return (
    <div className="admin-alert" role="alert">
      <strong>{parsed.message}</strong>
      {parsed.details.length > 0 && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          {parsed.details.map((line, idx) => (
            <li key={`${idx}-${line}`}>{line}</li>
          ))}
        </ul>
      )}
      {parsed.isStale && onReload ? (
        <div style={{ marginTop: 10 }}>
          <Button type="button" size="compact" emphasis="outline" onClick={onReload}>
            {reloadLabel || 'Tải lại dữ liệu mới nhất'}
          </Button>
        </div>
      ) : onRetry ? (
        <div style={{ marginTop: 10 }}>
          <Button type="button" size="compact" emphasis="outline" onClick={onRetry}>
            {retryLabel || 'Thử lại'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function LivePendingScreen({ title, contractNote }) {
  return (
    <div className="admin-panel">
      <div className="admin-empty">
        <h2>{title}</h2>
        <p>
          {contractNote ||
            'Backend hiện chưa cung cấp endpoint quản trị cho mục này. Các phân hệ đã gắn API thật gồm Sản phẩm, Tồn kho, Danh mục, Thương hiệu, Đơn hàng, Yêu cầu hủy, Khách hàng, Khuyến mãi, Cài đặt cửa hàng và Thống kê doanh số & hành vi.'}
        </p>
        <div className="admin-actions">
          <Link className="admin-link-button" to="/admin/products">Quản lý sản phẩm</Link>
          <Link className="admin-link-button admin-link-button--outline" to="/admin/orders">Đơn hàng</Link>
          <Link className="admin-link-button admin-link-button--outline" to="/admin/statistics">Thống kê</Link>
        </div>
      </div>
    </div>
  );
}
