import type { ClusterFinancialData, ClusterExtended, DaoValues, OperatorData } from "@/types/cluster";
import type { NetworkConfig } from "@/config/networks";

/** Build cluster id: lowercase owner + sorted operator IDs joined by dash */
export function buildClusterId(owner: string, operatorIds: number[]): string {
  const normalized = owner.trim().toLowerCase();
  const sorted = [...operatorIds].sort((a, b) => a - b);
  return `${normalized}-${sorted.join("-")}`;
}

const CLUSTER_FINANCIAL_QUERY = `
  query ClusterFinancial($clusterId: String!, $daoId: String!, $operatorIds: [String!]!) {
    _meta {
      block {
        number
      }
    }
    daovalues(id: $daoId) {
      networkFee
      networkFeeIndex
      networkFeeIndexBlockNumber
      minimumLiquidationCollateral
      minimumLiquidationCollateralSSV
      liquidationThreshold
      liquidationThresholdSSV
    }
    operators(where: { id_in: $operatorIds }) {
      id
      fee
      feeIndex
      feeIndexBlockNumber
    }
    cluster(id: $clusterId) {
      balance
      validatorCount
      networkFeeIndex
      index
      effectiveBalance
      feeAsset
    }
  }
`;

type SubgraphResponse = {
  data?: {
    _meta: { block: { number: number } };
    daovalues: {
      networkFee: string;
      networkFeeIndex: string;
      networkFeeIndexBlockNumber: string;
      minimumLiquidationCollateral: string;
      minimumLiquidationCollateralSSV: string;
      liquidationThreshold: string;
      liquidationThresholdSSV: string;
    } | null;
    operators: Array<{
      id: string;
      fee: string;
      feeIndex: string;
      feeIndexBlockNumber: string;
    }>;
    cluster: {
      balance: string;
      validatorCount: string;
      networkFeeIndex: string;
      index: string;
      effectiveBalance: string | null;
      feeAsset: string | null;
    } | null;
  };
  errors?: Array<{ message: string }>;
};

export function parseBigInt(s: string | null | undefined): bigint {
  if (s == null || s === "") return 0n;
  try {
    return BigInt(s);
  } catch {
    return 0n;
  }
}

export function parseNum(s: string | null | undefined): number {
  if (s == null || s === "") return 0;
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? 0 : n;
}

const DAO_ONLY_QUERY = `
  query DaoValues($daoId: String!) {
    daovalues(id: $daoId) {
      networkFee
      networkFeeIndex
      networkFeeIndexBlockNumber
      minimumLiquidationCollateral
      minimumLiquidationCollateralSSV
      liquidationThreshold
      liquidationThresholdSSV
    }
  }
`;

type DaoValuesResponse = {
  networkFee: string;
  networkFeeIndex: string;
  networkFeeIndexBlockNumber: string;
  minimumLiquidationCollateral: string;
  minimumLiquidationCollateralSSV: string;
  liquidationThreshold: string;
  liquidationThresholdSSV: string;
};

/** Fetch DAO values only from a subgraph (e.g. for use with Staging REST cluster/operators). */
export async function getDaoValuesFromSubgraph(
  subgraphUrl: string,
  daoId: string
): Promise<DaoValues> {
  const res = await fetch(subgraphUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: DAO_ONLY_QUERY, variables: { daoId } }),
  });
  const json = (await res.json()) as { data?: { daovalues: DaoValuesResponse | null } };
  if (!res.ok || !json.data?.daovalues) {
    throw new Error(`DAO values not found (HTTP ${res.status}). Use a network that has subgraph DAO data.`);
  }
  const d = json.data.daovalues;
  return {
    networkFee: parseBigInt(d.networkFee),
    networkFeeIndex: parseBigInt(d.networkFeeIndex),
    networkFeeIndexBlockNumber: parseNum(d.networkFeeIndexBlockNumber),
    minimumLiquidationCollateral: parseBigInt(d.minimumLiquidationCollateral),
    minimumLiquidationCollateralSSV: parseBigInt(d.minimumLiquidationCollateralSSV),
    liquidationThreshold: parseNum(d.liquidationThreshold),
    liquidationThresholdSSV: parseNum(d.liquidationThresholdSSV),
  };
}

/** Some subgraphs return effectiveBalance in ETH units (e.g. 96); normalize to wei for calculations. */
function normalizeEffectiveBalance(value: bigint): bigint {
  const WEI_THRESHOLD = 10n ** 15n; // 0.001 ETH in wei
  if (value > 0n && value < WEI_THRESHOLD) {
    return value * 10n ** 18n; // treat as ETH units
  }
  return value;
}

export async function getClusterFinancialData(
  owner: string,
  operatorIds: number[],
  network: NetworkConfig
): Promise<ClusterFinancialData> {
  const clusterId = buildClusterId(owner, operatorIds);
  const daoId = network.ssvNetworkAddress.toLowerCase();
  const operatorIdsStr = [...new Set(operatorIds)].map(String).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const apiKey = typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_SUBGRAPH_API_KEY : undefined;
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const res = await fetch(network.subgraphUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      query: CLUSTER_FINANCIAL_QUERY,
      variables: {
        clusterId,
        daoId,
        operatorIds: operatorIdsStr,
      },
    }),
  });

  const text = await res.text();
  let json: SubgraphResponse;
  try {
    json = JSON.parse(text) as SubgraphResponse;
  } catch {
    throw new Error(`Subgraph returned invalid JSON (HTTP ${res.status}). Response: ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const msg = typeof json === "object" && json && json !== null && "message" in json
      ? JSON.stringify((json as { message?: unknown }).message)
      : text.slice(0, 300);
    throw new Error(`Subgraph request failed (HTTP ${res.status}). Response: ${msg}`);
  }

  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }

  if (!json.data) {
    throw new Error(`No data returned from subgraph (HTTP ${res.status}). Response: ${text.slice(0, 300)}`);
  }

  const { cluster, daovalues, operators: rawOperators, _meta } = json.data;

  if (!cluster) {
    throw new Error("Cluster not found. Check owner address and operator IDs.");
  }

  if (!daovalues) {
    throw new Error("DAO values not found for this network.");
  }

  if (!rawOperators?.length || rawOperators.length !== operatorIdsStr.length) {
    throw new Error("Invalid operator set: one or more operator IDs not found.");
  }

  const blockNumber = _meta?.block?.number ?? 0;

  const dao: DaoValues = {
    networkFee: parseBigInt(daovalues.networkFee),
    networkFeeIndex: parseBigInt(daovalues.networkFeeIndex),
    networkFeeIndexBlockNumber: parseNum(daovalues.networkFeeIndexBlockNumber),
    minimumLiquidationCollateral: parseBigInt(daovalues.minimumLiquidationCollateral),
    minimumLiquidationCollateralSSV: parseBigInt(daovalues.minimumLiquidationCollateralSSV),
    liquidationThreshold: parseNum(daovalues.liquidationThreshold),
    liquidationThresholdSSV: parseNum(daovalues.liquidationThresholdSSV),
  };

  const operators: OperatorData[] = rawOperators.map((op) => ({
    id: op.id,
    fee: parseBigInt(op.fee),
    feeIndex: parseBigInt(op.feeIndex),
    feeIndexBlockNumber: parseNum(op.feeIndexBlockNumber),
  }));

  const clusterExtended: ClusterExtended = {
    balance: parseBigInt(cluster.balance),
    validatorCount: parseNum(cluster.validatorCount),
    networkFeeIndex: parseBigInt(cluster.networkFeeIndex),
    index: parseBigInt(cluster.index),
    effectiveBalance: cluster.effectiveBalance != null ? normalizeEffectiveBalance(parseBigInt(cluster.effectiveBalance)) : undefined,
    feeAsset: cluster.feeAsset === "ETH" || cluster.feeAsset === "SSV" ? cluster.feeAsset : undefined,
  };

  return {
    cluster: clusterExtended,
    dao,
    operators,
    blockNumber,
  };
}
