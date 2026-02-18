"use client";

import type {
  ClusterFinancialData,
  BurnRateResult,
  LiquidationCollateralResult,
  RunwayResult,
} from "@/types/cluster";
import { formatWeiToDisplay } from "@/lib/format";
import { BLOCKS_PER_DAY } from "@/lib/ssv-calc";

const ETH_32 = 32n * 10n ** 18n;
const BLOCKS_PER_YEAR = BLOCKS_PER_DAY * 365;

function weiToEth(wei: bigint): number {
  return Number(wei) / 1e18;
}

function formatEth(eth: number, maxFractionDigits: number = 11): string {
  return eth.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

interface ClusterOverviewProps {
  data: ClusterFinancialData;
  burnRate: BurnRateResult;
  /** Burn rate from contract (getBurnRate/getBurnRateSSV), null when views ABI not available */
  burnRateContract: bigint | null;
  liquidationCollateral: LiquidationCollateralResult;
  runway: RunwayResult;
}

export function ClusterOverview({
  data,
  burnRate,
  burnRateContract,
  liquidationCollateral,
  runway,
}: ClusterOverviewProps) {
  const { cluster, dao, operators } = data;
  const assetSymbol = cluster.feeAsset === "SSV" ? "SSV" : "ETH";
  const isEthMode =
    cluster.feeAsset === "ETH" &&
    cluster.effectiveBalance != null &&
    cluster.effectiveBalance > 0n;

  const effectiveBalanceEth = cluster.effectiveBalance
    ? weiToEth(cluster.effectiveBalance)
    : 0;
  const lbScale = isEthMode && cluster.effectiveBalance
    ? Number(cluster.effectiveBalance) / (32 * 1e18)
    : 1;

  const sumOperatorFees = operators.reduce((acc, op) => acc + op.fee, 0n);
  const operatorAnnualEth = weiToEth(sumOperatorFees);
  const operatorTotalEth = operatorAnnualEth * lbScale;
  const networkAnnualEth = weiToEth(dao.networkFee);
  const networkTotalEth = networkAnnualEth * lbScale;

  const burnRatePerBlock = burnRate.value;
  const burnRateAnnualWei = burnRatePerBlock * BigInt(BLOCKS_PER_YEAR);
  const burnRateAnnualEth = weiToEth(burnRateAnnualWei);

  const burnRateContractPerBlock = burnRateContract;
  const burnRateContractAnnualWei = burnRateContractPerBlock != null ? burnRateContractPerBlock * BigInt(BLOCKS_PER_YEAR) : 0n;
  const burnRateContractAnnualEth = burnRateContractAnnualWei > 0n ? weiToEth(burnRateContractAnnualWei) : 0;

  return (
    <section style={sectionStyle}>
      <h2 style={headingStyle}>Cluster Overview</h2>
      <div style={gridStyle}>
        <div style={columnStyle}>
          <MetricRow
            label="Effective Balance*"
            value={`${formatEth(effectiveBalanceEth, 4)} ETH`}
          />
          <MetricRow
            label="Balance*"
            value={
              <>
                {formatWeiToDisplay(cluster.balance, 18, assetSymbol, 11)}
                <span style={mutedStyle}>
                  {" "}({cluster.balance.toString()} wei)
                </span>
              </>
            }
          />
          <MetricRow
            label="Burn Rate"
            value={
              <>
                {formatEth(burnRateAnnualEth, 11)} ETH
                <br />
                <span style={mutedStyle}>
                  {formatWeiToDisplay(burnRatePerBlock, 18, "ETH/block", 11)}
                  {burnRate.mode === "eth" && (
                    <span style={checkStyle}> ✓</span>
                  )}
                </span>
              </>
            }
          />
          <MetricRow
            label="Burn Rate Contract"
            value={
              burnRateContract != null ? (
                <>
                  {formatEth(weiToEth(burnRateContractAnnualWei), 11)} {assetSymbol}
                  <br />
                  <span style={mutedStyle}>
                    {formatWeiToDisplay(burnRateContract, 18, `${assetSymbol}/block`, 11)}
                  </span>
                </>
              ) : (
                <span style={mutedStyle}>N/A (views contract not available)</span>
              )
            }
          />
          <div style={blockStyle}>
            <div style={sublabelStyle}>Operator Fees</div>
            <MetricRow label="Annual" value={`${formatEth(operatorAnnualEth, 11)}`} />
            <MetricRow label="LB Scale" value={`${formatEth(effectiveBalanceEth, 0)} EB = x${lbScale}`} />
            <MetricRow label="Total" value={`${formatEth(operatorTotalEth, 11)}`} />
          </div>
          <div style={blockStyle}>
            <div style={sublabelStyle}>Network Fee</div>
            <MetricRow label="Annual" value={`${formatEth(networkAnnualEth, 11)}`} />
            <MetricRow label="LB Scale" value={`${formatEth(effectiveBalanceEth, 0)} EB = x${lbScale}`} />
            <MetricRow label="Total" value={`${formatEth(networkTotalEth, 11)}`} />
          </div>
          <MetricRow
            label="Liquidation Collateral"
            value={
              <>
                {formatWeiToDisplay(liquidationCollateral.value, 18, "ETH", 11)}
                <span style={mutedStyle}>
                  {" "}({liquidationCollateral.value.toString()} wei)
                </span>
              </>
            }
          />
          <MetricRow
            label="Runway"
            value={
              runway.liquidatable ? (
                "Liquidatable"
              ) : runway.runwayDays != null && runway.runwayBlocks != null ? (
                <>
                  {runway.runwayDays.toLocaleString("en-US", { maximumFractionDigits: 2 })} days
                  <span style={mutedStyle}>
                    {" "}({runway.runwayBlocks.toString()} blocks)
                  </span>
                </>
              ) : (
                "N/A"
              )
            }
          />
        </div>
        <div style={columnStyle}>
          <div style={sublabelStyle}>Operators</div>
          {operators
            .slice()
            .sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10))
            .map((op) => {
              // Contract returns per-block fee in wei (same for ETH getOperatorFee and SSV getOperatorFeeSSV).
              // Show declared yearly (fee * BLOCKS_PER_YEAR) and per-block (fee).
              const opPerBlockWei = op.fee;
              const opAnnualWei = opPerBlockWei * BigInt(BLOCKS_PER_YEAR);
              return (
                <div key={op.id} style={operatorRowStyle}>
                  <span style={opIdStyle}>#{op.id}</span>
                  <span>
                    {formatWeiToDisplay(opAnnualWei, 18, assetSymbol, 11)}
                    {" "}
                    <span style={mutedStyle}>
                      ({formatWeiToDisplay(opPerBlockWei, 18, `${assetSymbol}/block`, 11)})
                    </span>
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </section>
  );
}

function MetricRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div style={metricRowStyle}>
      <span style={labelStyle}>{label}</span>
      <span style={valueStyle}>{value}</span>
    </div>
  );
}

const sectionStyle: React.CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "12px",
  padding: "1.25rem",
  marginBottom: "1.5rem",
};

const headingStyle: React.CSSProperties = {
  fontSize: "1rem",
  fontWeight: 600,
  color: "var(--text)",
  marginBottom: "1rem",
};

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "1.5rem",
};

const columnStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.5rem",
};

const blockStyle: React.CSSProperties = {
  marginTop: "0.25rem",
};

const sublabelStyle: React.CSSProperties = {
  fontSize: "0.8rem",
  fontWeight: 600,
  color: "var(--muted)",
  marginBottom: "0.25rem",
};

const metricRowStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  gap: "0.75rem",
  fontSize: "0.9rem",
};

const labelStyle: React.CSSProperties = {
  color: "var(--muted)",
  flexShrink: 0,
};

const valueStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  textAlign: "right",
  wordBreak: "break-all",
};

const mutedStyle: React.CSSProperties = {
  color: "var(--muted)",
  fontSize: "0.85em",
};

const checkStyle: React.CSSProperties = {
  color: "var(--success)",
};

const operatorRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  gap: "0.5rem",
  fontSize: "0.9rem",
  marginBottom: "0.35rem",
};

const opIdStyle: React.CSSProperties = {
  fontWeight: 600,
  minWidth: "2.5rem",
};
