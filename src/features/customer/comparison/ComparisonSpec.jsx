import "./ComparisonSpec.css";

export default function ComparisonSpec({ label, value, nodeId }) {
  return (
    <div className="comparison-spec" data-node-id={nodeId}>
      <span className="comparison-spec__label">{label}</span>
      <span className="comparison-spec__value">{value}</span>
    </div>
  );
}
