"use client";

import { useState } from "react";
import type { NetworkConfig } from "@/config/networks";
import type { ClusterInput as ClusterInputType } from "@/lib/get-cluster-data";

interface ClusterInputProps {
  networks: NetworkConfig[];
  currentNetwork: NetworkConfig;
  onNetworkChange: (net: NetworkConfig) => void;
  onInspect: (input: ClusterInputType) => void;
  loading: boolean;
  error: string | null;
}

const INPUT_MODE_OWNER = "owner";
const INPUT_MODE_CLUSTER_ID = "clusterId";

export function ClusterInput({
  networks,
  currentNetwork,
  onNetworkChange,
  onInspect,
  loading,
  error,
}: ClusterInputProps) {
  const [inputMode, setInputMode] = useState<typeof INPUT_MODE_OWNER | typeof INPUT_MODE_CLUSTER_ID>(INPUT_MODE_OWNER);
  const [owner, setOwner] = useState("");
  const [operatorInput, setOperatorInput] = useState("");
  const [clusterIdInput, setClusterIdInput] = useState("");

  const supportsClusterId = Boolean(
    currentNetwork.stagingApiBaseUrl && currentNetwork.stagingApiNetworkName
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inputMode === INPUT_MODE_CLUSTER_ID && supportsClusterId) {
      let id = clusterIdInput.trim();
      if (!id) return;
      if (/^[a-fA-F0-9]{64}$/.test(id)) id = `0x${id}`;
      if (!/^0x[a-fA-F0-9]{64}$/.test(id)) return;
      onInspect({ mode: "clusterId", clusterId: id });
      return;
    }
    const ids = operatorInput
      .split(/[\s,]+/)
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (!owner.trim()) return;
    if (ids.length === 0) return;
    onInspect({ mode: "owner", owner: owner.trim(), operatorIds: ids });
  }

  return (
    <form onSubmit={handleSubmit} style={formStyle}>
      {error && (
        <div style={errorStyle} role="alert">
          {error}
        </div>
      )}
      <div style={rowStyle}>
        <label style={labelStyle}>
          Network
          <select
            value={currentNetwork.chainId}
            onChange={(e) => {
              const net = networks.find((n) => n.chainId === Number(e.target.value));
              if (net) onNetworkChange(net);
            }}
            style={selectStyle}
          >
            {networks.map((n) => (
              <option key={n.chainId} value={n.chainId}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        {supportsClusterId && (
          <label style={labelStyle}>
            Input by
            <select
              value={inputMode}
              onChange={(e) =>
                setInputMode(e.target.value as typeof INPUT_MODE_OWNER | typeof INPUT_MODE_CLUSTER_ID)
              }
              style={selectStyle}
            >
              <option value={INPUT_MODE_OWNER}>Owner + Operator IDs</option>
              <option value={INPUT_MODE_CLUSTER_ID}>Cluster ID</option>
            </select>
          </label>
        )}
        {inputMode === INPUT_MODE_CLUSTER_ID && supportsClusterId ? (
          <label style={labelStyle}>
            Cluster ID
            <input
              type="text"
              value={clusterIdInput}
              onChange={(e) => setClusterIdInput(e.target.value)}
              placeholder="0x..."
              style={inputStyle}
              disabled={loading}
            />
          </label>
        ) : (
          <>
            <label style={labelStyle}>
              Owner address
              <input
                type="text"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="0x..."
                style={inputStyle}
                disabled={loading}
              />
            </label>
            <label style={labelStyle}>
              Operator IDs (comma-separated)
              <input
                type="text"
                value={operatorInput}
                onChange={(e) => setOperatorInput(e.target.value)}
                placeholder="5, 6, 7, 8"
                style={inputStyle}
                disabled={loading}
              />
            </label>
          </>
        )}
      </div>
      <button type="submit" disabled={loading} style={buttonStyle}>
        {loading ? "Loading…" : "Inspect"}
      </button>
    </form>
  );
}

const formStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "1rem",
  marginBottom: "1.5rem",
};

const errorStyle: React.CSSProperties = {
  padding: "0.75rem 1rem",
  background: "rgba(239, 68, 68, 0.15)",
  border: "1px solid var(--danger)",
  borderRadius: "8px",
  color: "var(--danger)",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "1rem",
  alignItems: "flex-end",
};

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.25rem",
  minWidth: "200px",
  flex: "1 1 200px",
};

const inputStyle: React.CSSProperties = {
  padding: "0.5rem 0.75rem",
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "6px",
  color: "var(--text)",
};

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  cursor: "pointer",
};

const buttonStyle: React.CSSProperties = {
  padding: "0.6rem 1.2rem",
  background: "var(--accent)",
  border: "none",
  borderRadius: "6px",
  color: "white",
  fontWeight: 600,
  alignSelf: "flex-start",
};
