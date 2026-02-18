"use client";

import { useState, useCallback } from "react";
import { networks, type NetworkConfig } from "@/config/networks";
import { getClusterBalance, getOperatorFeesFromContract, getBurnRateFromContract } from "@/lib/ssv-contract";
import { getClusterFinancialDataUnified, type ClusterInput as ClusterInputPayload } from "@/lib/get-cluster-data";
import {
  computeBurnRate,
  computeLiquidationCollateral,
  computeRunway,
} from "@/lib/ssv-calc";
import type {
  ClusterFinancialData,
  BurnRateResult,
  LiquidationCollateralResult,
  RunwayResult,
} from "@/types/cluster";
import { ClusterInput } from "@/components/ClusterInput";
import { ClusterOverview } from "@/components/ClusterOverview";
import { MathViewToggle } from "@/components/MathViewToggle";
import { BurnRateCard } from "@/components/BurnRateCard";
import { LiquidationCollateralCard } from "@/components/LiquidationCollateralCard";
import { RunwayCard } from "@/components/RunwayCard";

type ResultsState = {
  burnRate: BurnRateResult;
  liquidationCollateral: LiquidationCollateralResult;
  runway: RunwayResult;
  /** Burn rate from contract (getBurnRate/getBurnRateSSV), null when views ABI not available */
  burnRateContract: bigint | null;
} | null;

export default function Page() {
  const [currentNetwork, setCurrentNetwork] = useState<NetworkConfig>(networks[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clusterData, setClusterData] = useState<ClusterFinancialData | null>(null);
  const [results, setResults] = useState<ResultsState>(null);
  const [mathView, setMathView] = useState(false);

  const handleInspect = useCallback(
    async (input: ClusterInputPayload) => {
      setLoading(true);
      setError(null);
      setClusterData(null);
      setResults(null);
      try {
        const data = await getClusterFinancialDataUnified(input, currentNetwork);
        const owner = data.ownerAddress ?? (input.mode === "owner" ? input.owner : "");
        const operatorIds = data.operatorIds ?? (input.mode === "owner" ? input.operatorIds : []);
        let burnRateContract: bigint | null = null;
        if (owner && operatorIds.length > 0) {
          if (currentNetwork.ssvViewsAbi) {
            const contractFees = await getOperatorFeesFromContract(owner, operatorIds, currentNetwork);
            for (const op of data.operators) {
              const fee = contractFees.get(op.id);
              if (fee !== undefined) op.fee = fee;
            }
          }
          // Fetch burn rate from contract before updating cluster.balance. The contract
          // (getBurnRate/getBurnRateSSV) expects the cluster struct to match the stored
          // snapshot; passing the balance returned by getBalance can cause IncorrectClusterState().
          if (currentNetwork.ssvViewsAbi) {
            burnRateContract = await getBurnRateFromContract(
              owner,
              operatorIds,
              data.cluster,
              currentNetwork
            );
          }
          const updatedBalance = await getClusterBalance(
            owner,
            operatorIds,
            data.cluster,
            currentNetwork
          );
          data.cluster.balance = updatedBalance;
        }
        const burnRate = computeBurnRate(data);
        const liquidationCollateral = computeLiquidationCollateral(data, burnRate.value);
        const runway = computeRunway(data, burnRate.value, liquidationCollateral.value);
        setClusterData(data);
        setResults({
          burnRate,
          liquidationCollateral,
          runway,
          burnRateContract,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    },
    [currentNetwork]
  );

  const handleNetworkChange = useCallback((net: NetworkConfig) => {
    setCurrentNetwork(net);
    setError(null);
    setClusterData(null);
    setResults(null);
  }, []);

  return (
    <main style={mainStyle}>
      <header style={headerStyle}>
        <h1 style={h1Style}>SSV Cluster Financial Inspector</h1>
        <p style={subStyle}>
          Enter owner address and operator IDs to see burn rate, liquidation collateral, and runway.
        </p>
      </header>

      <ClusterInput
        networks={networks}
        currentNetwork={currentNetwork}
        onNetworkChange={handleNetworkChange}
        onInspect={handleInspect}
        loading={loading}
        error={error}
      />

      {clusterData && results && (
        <>
          <ClusterOverview
            data={clusterData}
            burnRate={results.burnRate}
            burnRateContract={results.burnRateContract}
            liquidationCollateral={results.liquidationCollateral}
            runway={results.runway}
          />
          <div style={toggleWrapStyle}>
            <MathViewToggle checked={mathView} onChange={setMathView} />
          </div>
          <div style={cardsStyle}>
            <BurnRateCard result={results.burnRate} mathView={mathView} />
            <LiquidationCollateralCard
              result={results.liquidationCollateral}
              mathView={mathView}
            />
            <RunwayCard result={results.runway} mathView={mathView} />
          </div>
        </>
      )}
    </main>
  );
}

const mainStyle: React.CSSProperties = {
  maxWidth: "900px",
  margin: "0 auto",
  padding: "2rem 1rem",
};

const headerStyle: React.CSSProperties = {
  marginBottom: "2rem",
};

const h1Style: React.CSSProperties = {
  fontSize: "1.75rem",
  fontWeight: 700,
  marginBottom: "0.5rem",
};

const subStyle: React.CSSProperties = {
  color: "var(--muted)",
  fontSize: "0.95rem",
};

const toggleWrapStyle: React.CSSProperties = {
  marginBottom: "1rem",
};

const cardsStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
  gap: "1rem",
};
