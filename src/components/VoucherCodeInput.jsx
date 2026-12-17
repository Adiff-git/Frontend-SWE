import { useState } from 'react';
import './VoucherCodeInput.css';

export default function VoucherCodeInput({ busy, onApply, formatError }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const code = value.trim();
    if (!code || busy) return;
    setError('');
    try {
      await onApply({ code });
      setValue('');
    } catch (err) {
      setError(formatError(err));
    }
  }

  return (
    <form className="voucher-code" onSubmit={submit}>
      <input
        aria-label="Mã giảm giá"
        placeholder="Nhập mã giảm giá"
        maxLength={128}
        disabled={busy}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError('');
        }}
      />
      <button type="submit" disabled={busy || !value.trim()}>Áp dụng mã</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
