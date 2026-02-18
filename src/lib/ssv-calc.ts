import type {
  ClusterFinancialData,
  BurnRateResult,
  LiquidationCollateralResult,
  RunwayResult,
} from "@/types/cluster";

export const BLOCKS_PER_DAY = 7160;
const DECIMALS = 18n;

/** Format wei to a readable number string for use in step-by-step (no symbol) */
function fmt(wei: bigint, decimals: number = 4): string {
  if (wei === 0n) return "0";
  const div = 10n ** BigInt(decimals);
  const int = wei / 10n ** DECIMALS;
  const frac = (wei % 10n ** DECIMALS) * div / 10n ** DECIMALS;
  if (frac === 0n) return int.toString();
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${int}.${fracStr}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Detect mode and compute burn rate with formula and steps */
export function computeBurnRate(data: ClusterFinancialData): BurnRateResult {
  const { cluster, dao, operators } = data;
  const isEthMode =
    cluster.feeAsset === "ETH" &&
    cluster.effectiveBalance != null &&
    cluster.effectiveBalance > 0n;

  const sumOperatorFees = operators.reduce((acc, op) => acc + op.fee, 0n);
  const networkFee = dao.networkFee;
  const feeSum = sumOperatorFees + networkFee;

  if (isEthMode && cluster.effectiveBalance != null) {
    // ETH Mode: (Σ Operator Fees + Network Fee) × (Total Effective Balance / 32)
    const eb = cluster.effectiveBalance;
    const ETH_32 = 32n * 10n ** DECIMALS;
    const burnRate = (feeSum * eb) / ETH_32;

    const ebFormatted = fmt(eb);
    const feeSumFormatted = fmt(feeSum);
    const rateFormatted = fmt(burnRate);

    const steps: string[] = [
      `Sum operator fees: ${operators.map((o) => fmt(o.fee)).join(" + ")} = ${fmt(sumOperatorFees)}`,
      `Add network fee: ${fmt(sumOperatorFees)} + ${fmt(networkFee)} = ${feeSumFormatted}`,
      `Total effective balance: ${ebFormatted} ETH`,
      `(Σ Operator Fees + Network Fee) × (Total ETH Staked / 32) = ${feeSumFormatted} × (${ebFormatted} / 32) = ${rateFormatted} ETH/Block`,
    ];

    return {
      value: burnRate,
      mode: "eth",
      assetSymbol: "ETH",
      englishFormula:
        "(Σ Operator Fees + Network Fee) × (Total ETH Staked / 32)",
      steps,
    };
  }

  // Standard (Legacy): (Σ Operator Fees + Network Fee) × Validator Count
  const validatorCount = cluster.validatorCount || 1;
  const burnRate = feeSum * BigInt(validatorCount);

  const feeSumFormatted = fmt(feeSum);
  const rateFormatted = fmt(burnRate);

  const steps: string[] = [
    `Sum operator fees: ${operators.map((o) => fmt(o.fee)).join(" + ")} = ${fmt(sumOperatorFees)}`,
    `Add network fee: ${fmt(sumOperatorFees)} + ${fmt(networkFee)} = ${feeSumFormatted} SSV`,
    `(Σ Operator Fees + Network Fee) × Validator Count = ${feeSumFormatted} × ${validatorCount} = ${rateFormatted} SSV/Block`,
  ];

  return {
    value: burnRate,
    mode: "standard",
    assetSymbol: "SSV",
    englishFormula: "(Σ Operator Fees + Network Fee) × Validator Count",
    steps,
  };
}

/** Compute required liquidation collateral with formula and steps */
export function computeLiquidationCollateral(
  data: ClusterFinancialData,
  burnRate: bigint
): LiquidationCollateralResult {
  const { cluster, dao } = data;
  const isEthMode = cluster.feeAsset === "ETH";
  const ltp = isEthMode ? dao.liquidationThreshold : dao.liquidationThresholdSSV;
  const minLc = isEthMode
    ? dao.minimumLiquidationCollateral
    : dao.minimumLiquidationCollateralSSV;
  const symbol = isEthMode ? "ETH" : "SSV";

  const dynamicLc = burnRate * BigInt(ltp);
  const lc = dynamicLc > minLc ? dynamicLc : minLc;

  const steps: string[] = [
    `Dynamic: Burn Rate × Liquidation Period = ${fmt(burnRate)} × ${fmtNum(ltp)} blocks = ${fmt(dynamicLc)} ${symbol}`,
    `DAO Minimum: ${fmt(minLc)} ${symbol}`,
    `Result: MAX(${fmt(dynamicLc)}, ${fmt(minLc)}) = ${fmt(lc)} ${symbol}`,
  ];

  return {
    value: lc,
    assetSymbol: symbol,
    englishFormula: "MAX(DAO Minimum, Burn Rate × Liquidation Period)",
    steps,
  };
}

/** Compute operational runway with formula and steps */
export function computeRunway(
  data: ClusterFinancialData,
  burnRate: bigint,
  liquidationCollateral: bigint
): RunwayResult {
  const { cluster } = data;
  const symbol = cluster.feeAsset === "ETH" ? "ETH" : "SSV";
  const balance = cluster.balance;
  const residualBalance = balance - liquidationCollateral;
  const liquidatable = residualBalance <= 0n;

  const steps: string[] = [
    `Residual: Balance − Liquidation Collateral = ${fmt(balance)} − ${fmt(liquidationCollateral)} = ${fmt(residualBalance)} ${symbol}`,
  ];

  if (liquidatable) {
    steps.push("Residual ≤ 0 → Cluster is liquidatable.");
    return {
      runwayDays: null,
      runwayBlocks: null,
      liquidatable: true,
      residualBalance,
      englishFormula: "(Total Balance − Liquidation Collateral) / Burn Rate",
      steps,
    };
  }

  if (burnRate === 0n) {
    steps.push("Burn rate is 0 → Runway is infinite.");
    return {
      runwayDays: null,
      runwayBlocks: null,
      liquidatable: false,
      residualBalance,
      englishFormula: "(Total Balance − Liquidation Collateral) / Burn Rate",
      steps: [...steps, "Runway: N/A (no burn)"],
    };
  }

  const runwayBlocks = residualBalance / burnRate;
  const runwayDays = Number(runwayBlocks) / BLOCKS_PER_DAY;

  steps.push(
    `Blocks: Residual / Burn Rate = ${fmt(residualBalance)} / ${fmt(burnRate)} = ${runwayBlocks.toString()} blocks`
  );
  steps.push(
    `Days: ${runwayBlocks.toString()} / ${BLOCKS_PER_DAY} ≈ ${fmtNum(runwayDays)} days`
  );

  return {
    runwayDays,
    runwayBlocks,
    liquidatable: false,
    residualBalance,
    englishFormula: "(Total Balance − Liquidation Collateral) / Burn Rate",
    steps,
  };
}
