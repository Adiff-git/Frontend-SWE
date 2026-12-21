import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import useAuth from '../../../hooks/useAuth';
import ProductCard from '../products/ProductCard';
import ProductLink from '../products/ProductLink';
import { loadRecent } from './recentApi';
import './RecentlyViewed.css';

export default function RecentlyViewed({ preview = false }) {
  const { user, generation, status } = useAuth();
  const enabled = status === 'authenticated' && import.meta.env.VITE_USE_MOCKS !== 'true';
  const query = useInfiniteQuery({
    queryKey: ['recentlyViewed', user?.id, generation, preview],
    enabled,
    initialPageParam: 0,
    queryFn: context => loadRecent(context, preview ? 5 : 12, generation),
    getNextPageParam: page => page.next,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const cards = query.data?.pages.flatMap(page => page.cards) ?? [];

  return (
    <section className="recent-products">
      <h2>Sản phẩm đã xem</h2>
      {cards.length > 0 && <div className={preview ? 'recent-products__list' : 'recent-products__grid'}>
        {cards.map(product => preview ? (
          <ProductLink key={product.id} productId={product.id} className="recent-products__row">
            {product.image && <img src={product.image} alt="" />}
            <span>{product.name}<strong>{product.price}</strong></span>
          </ProductLink>
        ) : <ProductCard key={product.id} product={product} sourceContext="OTHER" readOnly />)}
      </div>}
      {query.isFetching && <p role="status">Đang tải sản phẩm…</p>}
      {query.isError && <div role="alert">
        <p>Không thể tải sản phẩm đã xem.</p>
        <button type="button" disabled={query.isFetching} onClick={() =>
          query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()}>Thử lại</button>
      </div>}
      {(!enabled || query.isSuccess) && !cards.length && <p>
        Bạn chưa xem sản phẩm nào. <Link to="/products">Khám phá sản phẩm</Link>
      </p>}
      {!preview && query.hasNextPage && !query.isError && !query.isFetching &&
        <button type="button" onClick={() => query.fetchNextPage()}>Xem thêm</button>}
    </section>
  );
}
