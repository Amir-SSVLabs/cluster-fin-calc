"use client";

import type { RunwayResult } from "@/types/cluster";

interface RunwayCardProps {
  result: RunwayResult;
  mathView: boolean;
}

export function RunwayCard({ result, mathView }: RunwayCardProps) {
  const displayValue = result.liquidatable ? (
    <span style={liquidatableStyle}>Liquidatable</span>
  ) : result.runwayDays != null ? (
    `~${result.runwayDays.toLocaleString("en-US", { maximumFractionDigits: 2 })} Days`
  ) : (
    "N/A"
  );

  return (
    <section style={cardStyle}>
      <h3 style={titleStyle}>Operational Runway</h3>
      <p style={valueStyle}>{displayValue}</p>
      {mathView && (
        <div style={mathStyle}>
          <p style={formulaLabelStyle}>Formula</p>
          <p style={formulaStyle}>{result.englishFormula}</p>
          <p style={formulaLabelStyle}>Step-by-step</p>
          <ol style={stepsStyle}>
            {result.steps.map((s, i) => (
              <li key={i} style={stepItemStyle}>
                {s}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

const cardStyle: React.CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "12px",
  padding: "1.25rem",
};

const titleStyle: React.CSSProperties = {
  fontSize: "0.9rem",
  color: "var(--muted)",
  marginBottom: "0.5rem",
  fontWeight: 600,
};

const valueStyle: React.CSSProperties = {
  fontSize: "1.5rem",
  fontWeight: 700,
};

const liquidatableStyle: React.CSSProperties = {
  color: "var(--danger)",
  fontWeight: 700,
};

const mathStyle: React.CSSProperties = {
  marginTop: "1rem",
  paddingTop: "1rem",
  borderTop: "1px solid var(--border)",
};

const formulaLabelStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  color: "var(--muted)",
  marginTop: "0.75rem",
  marginBottom: "0.25rem",
};

const formulaStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  fontSize: "0.9rem",
};

const stepsStyle: React.CSSProperties = {
  margin: 0,
  paddingLeft: "1.25rem",
  fontSize: "0.85rem",
  color: "var(--muted)",
};

const stepItemStyle: React.CSSProperties = {
  marginBottom: "0.35rem",
};
