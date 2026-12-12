import './QuantityStepper.css';

export default function QuantityStepper({
  value,
  onChange,
  decrementDisabled,
  incrementDisabled,
  decrementLabel,
  incrementLabel,
  ariaLive,
  className = '',
}) {
  return (
    <div className={`quantity-stepper ${className}`.trim()}>
      <button
        type="button"
        aria-label={decrementLabel}
        disabled={decrementDisabled}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <output aria-live={ariaLive}>{value}</output>
      <button
        type="button"
        aria-label={incrementLabel}
        disabled={incrementDisabled}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
