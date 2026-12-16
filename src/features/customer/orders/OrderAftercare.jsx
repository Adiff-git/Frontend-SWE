import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Button from "../../../components/Button";
import Dialog from "../../../components/Dialog";
import { getStore } from "../checkout/checkoutApi";
import { cancelOrder } from "./ordersApi";
import { money, orderDate } from "./orderDisplay";

const states = {
  REQUESTED: "Đang chờ duyệt yêu cầu hủy",
  REJECTED: "Yêu cầu hủy bị từ chối",
  REFUNDED: "Đã hoàn điểm",
};

function StoreReturns() {
  const [open, setOpen] = useState(false);
  const store = useQuery({ queryKey: ["store"], queryFn: getStore, enabled: open, retry: false });
  return <section className="order-confirmation__card order-support">
    <h2>Trả hàng và hoàn tiền</h2>
    <p>Vui lòng đến cửa hàng gần nhất để được hỗ trợ trả hàng và hoàn tiền.</p>
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Xem địa chỉ cửa hàng</summary>
      {open && store.isPending && <p role="status">Đang tải cửa hàng…</p>}
      {store.isError && <p role="alert">Không thể tải danh sách. <button onClick={() => store.refetch()}>Thử lại</button></p>}
      {store.data?.branches.map((branch) => <div key={branch.name + branch.address}>
        <strong>{branch.name}</strong>
        <p>{branch.address}</p>
        {branch.openingHours && <p>{branch.openingHours}</p>}
        {branch.phone && <a href={"tel:" + branch.phone}>{branch.phone}</a>}
      </div>)}
      {store.data?.branches.length === 0 && <p>Chưa có địa chỉ cửa hàng. Vui lòng liên hệ {store.data.store.hotline}.</p>}
    </details>
  </section>;
}

function CancelOrder({ order, online, points }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const [custom, setCustom] = useState("");
  const reason = choice === "other" ? custom.trim() : choice;
  const tooLong = Array.from(reason).length > 500;
  const credit = online ? Number(order.payment?.amountVnd ?? order.cashPayableVnd) + points : points;
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => cancelOrder(order.id, reason),
    onSuccess: (request) => {
      setOpen(false);
      if (request) {
        client.setQueryData(["orders", "detail", String(order.id)], (prev) =>
          prev && { ...prev, cancellationRequest: request });
      }
      client.invalidateQueries({ queryKey: ["points"] });
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["orders"] }),
  });
  const label = online ? "Yêu cầu hủy đơn" : "Hủy đơn hàng";
  return <>
    <Button disabled={mutation.isPending} onClick={() => { mutation.reset(); setOpen(true); }}>{label}</Button>
    <Dialog open={open} title={label + " " + order.orderNumber} dismissible={!mutation.isPending} onClose={() => setOpen(false)}>
      <div className="order-support">
        <p>{online ? "Đơn hàng sẽ tạm dừng xử lý trong khi chờ duyệt." : "Đơn hàng sẽ được hủy ngay khi bạn xác nhận."}</p>
        {credit > 0 && <p>{online ? "Nếu được duyệt, toàn bộ số tiền đã trả và điểm đã dùng sẽ được hoàn vào ví điểm." : "Điểm đã dùng sẽ được hoàn vào ví."}
          {" "}<strong>Dự kiến hoàn {credit.toLocaleString("vi-VN")} điểm ({money(credit)}).</strong></p>}
        <label>Lý do hủy {online ? "(bắt buộc)" : "(không bắt buộc)"}
          <select value={choice} disabled={mutation.isPending} onChange={(event) => setChoice(event.target.value)}>
            <option value="">Chọn lý do</option>
            <option>Muốn thay đổi sản phẩm</option>
            <option>Muốn thay đổi địa chỉ nhận hàng</option>
            <option>Không còn nhu cầu</option>
            <option value="other">Lý do khác</option>
          </select>
        </label>
        {choice === "other" && <label>Nhập lý do (tối đa 500 ký tự)
          <textarea rows={3} value={custom} disabled={mutation.isPending} onChange={(event) => setCustom(event.target.value)} />
        </label>}
        {tooLong && <p role="alert">Lý do vượt quá 500 ký tự.</p>}
        {mutation.isError && <p role="alert">{mutation.error.status === 409
          ? "Trạng thái đơn hàng đã thay đổi. Vui lòng kiểm tra lại."
          : "Không thể gửi yêu cầu hủy. Vui lòng thử lại."}</p>}
        <div className="order-confirmation__actions">
          <button disabled={mutation.isPending} onClick={() => setOpen(false)}>Giữ đơn hàng</button>
          <Button loading={mutation.isPending} disabled={tooLong || (online && !reason)} onClick={() => mutation.mutate()}>
            {online ? "Gửi yêu cầu" : "Xác nhận hủy"}
          </Button>
        </div>
      </div>
    </Dialog>
  </>;
}

export default function OrderAftercare({ order, method }) {
  if (order.status === "COMPLETED") return <StoreReturns />;
  const request = order.cancellationRequest;
  const online = order.payment?.method === "VNPAY" || method?.code === "VNPAY" || !!request;
  const points = order.payment?.pointsUsedVnd ?? order.pointsUsedVnd ?? 0;
  const credit = request?.creditedVnd ?? order.creditedVnd ??
    (!online && order.status === "CANCELLED" ? points : 0);
  const eligible = (order.status === "CONFIRMED" || (!online && order.status === "PENDING")) &&
    (!request || request.state === "REJECTED");
  return <>
    {(request || credit > 0) && <section className="order-confirmation__card order-support" aria-live="polite">
      <h2>{states[request?.state] ?? "Đã hoàn điểm"}</h2>
      {request && <p>Ngày gửi {orderDate(request.requestedAt)} · {request.reason}</p>}
      {request?.decidedAt && <p>Ngày xử lý {orderDate(request.decidedAt)}</p>}
      {request?.rejectionReason && <p>Lý do từ chối: {request.rejectionReason}</p>}
      {credit > 0 && <p>Đã cộng {credit.toLocaleString("vi-VN")} điểm vào <Link to="/profile/points">Ví điểm</Link>.</p>}
    </section>}
    {eligible && <div className="order-confirmation__actions">
      <CancelOrder order={order} online={online} points={points} />
    </div>}
  </>;
}
