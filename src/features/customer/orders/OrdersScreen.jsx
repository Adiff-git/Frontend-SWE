import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { listOrders } from './ordersApi';
import { money, orderDate, statusLabels } from './orderDisplay';
import { formatVariantDescription } from '../products/productUtils';
import chevronRightIcon from '../../../assets/account/chevron-right.svg';
import './OrdersScreen.css';

const tabs = Object.entries({ ALL: 'Tất cả', ...statusLabels });

export default function OrdersScreen() {
  const [params, setParams] = useSearchParams();
  const status = Object.hasOwn(statusLabels, params.get('status')) ? params.get('status') : undefined;
  const requestedPage = Number(params.get('page'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2147483647
    ? requestedPage : 0;
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['orders', 'list', { page, status }],
    queryFn: () => listOrders({ page, status }),
    retry: false,
  });

  function selectPage(nextPage, filter) {
    setParams({ ...(filter && { status: filter }), page: String(nextPage) });
  }

  return (
    <div className="orders-screen">
      <div className="orders-screen__header">
        <h1 className="orders-screen__title">Đơn hàng của tôi</h1>
        <p className="orders-screen__subtitle">Theo dõi trạng thái và xem lại những sản phẩm bạn đã đặt mua.</p>
      </div>
      <div className="orders-screen__tabs" role="group" aria-label="Lọc đơn hàng theo trạng thái">
        {tabs.map(([key, label]) => {
          const active = (status ?? 'ALL') === key;
          return (
            <button key={key} type="button" aria-pressed={active}
              className={active ? 'orders-screen__tab orders-screen__tab--active' : 'orders-screen__tab'}
              onClick={() => selectPage(0, key === 'ALL' ? undefined : key)}>
              {label}
            </button>
          );
        })}
      </div>
      {isPending && <p role="status">Đang tải đơn hàng...</p>}
      {isError && <p role="alert">Không thể tải đơn hàng. <button onClick={() => refetch()}>Thử lại</button></p>}
      {data && <div className="orders-screen__list">
        {data.items.length === 0 && (
          <div className="orders-screen__empty">
            <p className="orders-screen__empty-title">Không tìm thấy đơn hàng phù hợp</p>
            {page > 0 && <button onClick={() => selectPage(0, status)}>Về trang đầu</button>}
          </div>
        )}
        {data.items.map((ord) => (
            <div key={ord.id} className="order-card">
              {/* Order Info Row */}
              <div className="order-card__header">
                <span className="order-card__id">#{ord.orderNumber}</span>
                <span className="order-card__date">
                  Đặt ngày {orderDate(ord.placedAt)} · {ord.itemCount} sản phẩm
                </span>
                <div className="order-card__badge">
                  <span>{statusLabels[ord.status]}</span>
                </div>
              </div>

              {/* Order Items */}
              <div className="order-card__items">
                {ord.itemPreview.map((item) => (
                  <div key={item.id} className="order-card__item">
                    <div className="order-card__item-img-wrap">
                      {item.primaryImageUrl && <img src={item.primaryImageUrl} alt="" className="order-card__item-img" />}
                    </div>
                    <div className="order-card__item-info">
                      <p className="order-card__item-name">{item.productNameSnapshot}</p>
                      <p className="order-card__item-variant">{formatVariantDescription(item.variantOptionsSnapshot, item.variantSkuSnapshot)}</p>
                    </div>
                    <span className="order-card__item-price">SL {item.quantity}</span>
                  </div>
                ))}
              </div>

              {/* Payment and Total Row */}
              <div className="order-card__total-row">
                <p className="order-card__payment-info">{ord.remainingItemCount > 0 && '+' + ord.remainingItemCount + ' sản phẩm khác'}</p>
                <div className="order-card__total-wrap">
                  <span className="order-card__total-label">Thành tiền:</span>
                  <span className="order-card__total-price">{money(ord.payableTotal.amount)}</span>
                </div>
              </div>

              <div className="order-card__actions">
                <Link className="order-card__detail-btn" to={`/orders/${ord.id}`}>
                  Xem chi tiết
                  <img src={chevronRightIcon} alt="" width="16" height="16" />
                </Link>
              </div>
            </div>
        ))}
        {data.totalPages > 1 && page < data.totalPages && (
          <nav className="orders-screen__pages" aria-label="Trang đơn hàng">
            <button disabled={!page} onClick={() => selectPage(page - 1, status)}>Trang trước</button>
            <span>{page + 1} / {data.totalPages}</span>
            <button disabled={page + 1 >= data.totalPages} onClick={() => selectPage(page + 1, status)}>Trang sau</button>
          </nav>
        )}
      </div>}
    </div>
  );
}
