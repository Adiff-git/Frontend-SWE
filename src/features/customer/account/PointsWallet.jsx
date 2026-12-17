import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { IconWallet } from "@tabler/icons-react";
import { api } from "../../../api/client";
import { getPoints } from "../checkout/checkoutApi";
import "./PointsWallet.css";

const labels = {
  ORDER_SPEND: "Thanh toán đơn hàng",
  HOLD_RELEASE: "Hoàn điểm tạm giữ",
  ORDER_REFUND: "Hoàn điểm đơn hàng",
  PAYMENT_CREDIT: "Hoàn điểm giao dịch thanh toán",
  CASH_OUT: "Rút điểm",
};
const points = (value) => value.toLocaleString("vi-VN") + " điểm";

export default function PointsWallet() {
  const [page, setPage] = useState(0);
  const balance = useQuery({ queryKey: ["points", "balance"], queryFn: getPoints, retry: false });
  const ledger = useQuery({
    queryKey: ["points", "ledger", page],
    queryFn: () => api.get("/api/me/points/ledger", { page, size: 20 }),
    retry: false,
  });
  const history = ledger.data;
  return <main className="points-wallet">
    <header>
      <h1><IconWallet aria-hidden="true" /> Ví điểm</h1>
      {balance.isPending && <p role="status">Đang tải số dư…</p>}
      {balance.isError && <p role="alert">Không thể tải số dư. <button onClick={() => balance.refetch()}>Thử lại</button></p>}
      {balance.data && <strong>{points(balance.data.balanceVnd)}</strong>}
      <p>1 điểm = 1₫. Bạn có thể dùng điểm khi thanh toán đơn hàng.</p>
    </header>
    <section>
      <h2>Lịch sử giao dịch</h2>
      {ledger.isPending && <p role="status">Đang tải giao dịch…</p>}
      {ledger.isError && <p role="alert">Không thể tải giao dịch. <button onClick={() => ledger.refetch()}>Thử lại</button></p>}
      {history?.items.length === 0 && <p>Chưa có giao dịch nào.</p>}
      <ul>{history?.items.map((entry, index) => <li key={entry.createdAt + "-" + index}>
        <div>
          <strong>{labels[entry.type]}</strong>
          <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("vi-VN")}</time>
          {entry.reason && <span>{entry.reason}</span>}
          {entry.orderId && <Link to={"/orders/" + entry.orderId}>Xem đơn hàng #{entry.orderId}</Link>}
          {entry.paymentId && <Link to={"/checkout/payments/" + entry.paymentId}>Giao dịch #{entry.paymentId}</Link>}
        </div>
        <div>
          <strong className={entry.amountVnd > 0 ? "points-wallet__credit" : ""}>
            {entry.amountVnd > 0 ? "+" : ""}{points(entry.amountVnd)}
          </strong>
          <small>Số dư {points(entry.balanceAfterVnd)}</small>
        </div>
      </li>)}</ul>
      {(page > 0 || history?.totalPages > 1) && <nav aria-label="Trang giao dịch">
        <button disabled={!page} onClick={() => setPage(page - 1)}>Trang trước</button>
        <span>Trang {page + 1}</span>
        <button disabled={!history || page + 1 >= history.totalPages} onClick={() => setPage(page + 1)}>Trang sau</button>
      </nav>}
    </section>
  </main>;
}
