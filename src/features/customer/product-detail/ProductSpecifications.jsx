import { IconBatteryCharging, IconCamera, IconCpu, IconDeviceMobile } from "@tabler/icons-react";
import "./ProductSpecifications.css";

const icons = { chip: IconCpu, camera: IconCamera, phone: IconDeviceMobile, battery: IconBatteryCharging };

export default function ProductSpecifications({ specifications = [] }) {
  return <section className="product-specifications" data-node-id="299:1670">
    <div className="product-specifications__intro">
      <p className="product-detail__eyebrow">THÔNG SỐ KỸ THUẬT</p>
      <h2 className="product-detail__section-title">Chi tiết phần cứng</h2>
    </div>
    <div className="product-specifications__groups">{specifications.length ? specifications.map((group, index) => {
      const Icon = icons[group.icon] ?? IconCpu;
      return <details className="product-specifications__group" key={group.title} open={index === 0}><summary><span className="product-specifications__icon"><Icon size={18} /></span><strong>{index + 1}. {group.title}</strong><span className="product-specifications__chevron">⌄</span></summary><dl>{group.items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>;
    }) : <p className="product-specifications__description">Chưa có thông số kỹ thuật.</p>}</div>
  </section>;
}