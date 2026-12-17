import { useId } from 'react';
import { asset } from './adminAssets';
import Button from '../../components/Button';

const icons = { products: '6ae2c.svg', categories: '2aa17.svg', brands: 'efa45.svg', orders: 'd7b3b.svg', customers: '7e361.svg', promotions: 'c36c7.svg', statistics: 'c759f.svg', settings: '5164f.svg', plus: 'f6d0a.svg', search: 'dc863.svg', edit: '5164f.svg', upload: '2cb1b.svg' };
export function Icon({ name }) { return <img className="admin-icon" src={asset(icons[name] || icons.products)} alt="" />; }
export function PageHeading({ title, description, children }) { return <div className="admin-page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div><div className="admin-actions">{children}</div></div>; }
export function Panel({ title, description, children, actions, className = '' }) { return <section className={`admin-panel ${className}`}><div className="admin-panel-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{actions}</div>{children}</section>; }
export function Badge({ children, tone = 'neutral' }) { return <span className={`admin-badge admin-badge--${tone}`}>{children}</span>; }
export function Empty({ title = 'Chưa có dữ liệu', description = 'Thêm bản ghi đầu tiên để bắt đầu.', children }) { return <div className="admin-empty"><Icon name="products" /><h2>{title}</h2><p>{description}</p>{children}</div>; }
export function Alert({ children }) { return <div className="admin-alert" role="alert">{children}</div>; }
export function AdminTable({ columns, children, label }) { const id = useId(); return <div className="admin-table-scroll" role="region" aria-label={label} tabIndex={0}><table className="admin-table"><caption className="admin-sr-only" id={id}>{label}</caption><thead><tr>{columns.map(c => <th scope="col" key={c.key || c.label} aria-sort={c.sortDirection}>{c.action ? <button type="button" onClick={c.action}>{c.label} {c.sortDirection === 'ascending' ? '↑' : c.sortDirection === 'descending' ? '↓' : ''}</button> : c.label}</th>)}</tr></thead><tbody>{children}</tbody></table></div>; }
export function Pagination({ count, page, size, onPage, onSize }) {
  const pages = Math.max(1, Math.ceil(count / size));
  const outOfRange = page > pages;
  const rangeLabel = count === 0
    ? '0 kết quả'
    : outOfRange
      ? `Trang ${page} (ngoài phạm vi ${pages} trang / ${count} kết quả)`
      : `${(page - 1) * size + 1}–${Math.min(page * size, count)} trong ${count} kết quả`;
  return (
    <div className="admin-pagination">
      <span>{rangeLabel}</span>
      <label>
        Số dòng{' '}
        <select value={size} onChange={(e) => onSize(Number(e.target.value))}>
          {[10, 25, 50].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <div className="admin-actions">
        <Button size="compact" emphasis="outline" disabled={page <= 1} onClick={() => onPage(outOfRange ? pages : page - 1)}>
          Trước
        </Button>
        <span>Trang {page} / {pages}</span>
        <Button size="compact" emphasis="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Sau
        </Button>
      </div>
    </div>
  );
}
