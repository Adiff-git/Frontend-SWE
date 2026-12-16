import { useState } from "react";
import "./PriceInput.css";

const formatVnd = (value) => new Intl.NumberFormat("vi-VN").format(value);

export default function PriceInput({ label, value, emptyValue, placeholder, isUnlimited, onCommit }) {
  // null means "not editing": show the value coming from the filters
  const [draft, setDraft] = useState(null);

  const committedText = isUnlimited ? "" : formatVnd(value);
  const text = draft === null ? committedText : draft && formatVnd(Number(draft));

  // Apply only when the user is done typing, so a half-typed number is not clamped
  function commit() {
    if (draft === null) return;
    onCommit(draft === "" ? emptyValue : Number(draft));
    setDraft(null);
  }

  return (
    <input
      className="price-input"
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}