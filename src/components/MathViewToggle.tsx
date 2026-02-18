"use client";

interface MathViewToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function MathViewToggle({ checked, onChange }: MathViewToggleProps) {
  return (
    <label style={labelStyle}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={inputStyle}
      />
      <span>Math View (formulas & step-by-step)</span>
    </label>
  );
}

const labelStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.5rem",
  cursor: "pointer",
  color: "var(--muted)",
  fontSize: "0.9rem",
};

const inputStyle: React.CSSProperties = {
  width: "1rem",
  height: "1rem",
  accentColor: "var(--accent)",
};
