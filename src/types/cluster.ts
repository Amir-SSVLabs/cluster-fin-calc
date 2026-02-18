/** Cluster snapshot from subgraph (balance, indexes, validator count) */
export interface ClusterSnapshot {
  balance: bigint;
  validatorCount: number;
  networkFeeIndex: bigint;
  index: bigint;
}

/** Operator fee data from subgraph */
export interface OperatorData {
  id: string;
  fee: bigint;
  feeIndex: bigint;
  feeIndexBlockNumber: number;
}

/** DAO values from subgraph (ETH and SSV variants) */
export interface DaoValues {
  networkFee: bigint;
  networkFeeIndex: bigint;
  networkFeeIndexBlockNumber: number;
  minimumLiquidationCollateral: bigint;
  minimumLiquidationCollateralSSV: bigint;
  liquidationThreshold: number; // blocks (ETH)
  liquidationThresholdSSV: number; // blocks (SSV)
}

/** Cluster with optional ETH-mode fields (effectiveBalance, feeAsset) */
export interface ClusterExtended extends ClusterSnapshot {
  effectiveBalance?: bigint;
  feeAsset?: "ETH" | "SSV";
}

/** Normalized payload returned by getClusterFinancialData */
export interface ClusterFinancialData {
  cluster: ClusterExtended;
  dao: DaoValues;
  operators: OperatorData[];
  blockNumber: number;
  /** Set when loaded by cluster ID (e.g. Staging API) so balance can be refreshed */
  ownerAddress?: string;
  operatorIds?: number[];
}

/** Result for Burn Rate with formula and steps for Math View */
export interface BurnRateResult {
  value: bigint;
  mode: "standard" | "eth";
  assetSymbol: string;
  englishFormula: string;
  steps: string[];
}

/** Result for Liquidation Collateral */
export interface LiquidationCollateralResult {
  value: bigint;
  assetSymbol: string;
  englishFormula: string;
  steps: string[];
}

/** Result for Operational Runway */
export interface RunwayResult {
  runwayDays: number | null;
  runwayBlocks: bigint | null;
  liquidatable: boolean;
  residualBalance: bigint;
  englishFormula: string;
  steps: string[];
}
