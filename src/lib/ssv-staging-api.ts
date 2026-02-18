import { keccak256, encodeAbiParameters } from "viem";
import type { ClusterFinancialData, ClusterExtended, OperatorData } from "@/types/cluster";
import type { NetworkConfig } from "@/config/networks";
import { networks } from "@/config/networks";
import { getDaoValuesFromSubgraph, parseBigInt, parseNum } from "@/lib/ssv-subgraph";
import { getOperatorFeesFromContract } from "@/lib/ssv-contract";

/**
 * Compute the on-chain cluster identifier (bytes32) from owner and operator IDs.
 * Matches SSV contract/cluster hash: keccak256(abi.encode(owner, operatorIds)).
 */
export function computeClusterIdHash(owner: string, operatorIds: number[]): string {
  const sorted = [...operatorIds].sort((a, b) => a - b);
  const encoded = encodeAbiParameters(
    [{ type: "address" }, { type: "uint64[]" }],
    [owner as `0x${string}`, sorted.map((id) => BigInt(id))]
  );
  return keccak256(encoded);
}

/** Staging REST API cluster response (single cluster). */
type StagingClusterResponse = {
  type: "cluster";
  cluster: {
    validatorCount: number;
    operators: number[];
    ownerAddress: string;
    balance: string;
    effectiveBalance: string;
    networkFeeIndex: string;
    index: string;
    blockNumber: string;
    clusterId: string;
  };
};

/** Staging REST API operator response. */
type StagingOperatorResponse = {
  id: number;
  fee: string;
  [key: string]: unknown;
};

/** effectiveBalance from staging may be in ETH units; normalize to wei for calculations. */
function normalizeEffectiveBalance(value: bigint): bigint {
  const WEI_THRESHOLD = 10n ** 15n;
  if (value > 0n && value < WEI_THRESHOLD) {
    return value * 10n ** 18n;
  }
  return value;
}

async function fetchStagingCluster(
  baseUrl: string,
  networkName: string,
  clusterId: string
): Promise<StagingClusterResponse["cluster"]> {
  const url = `${baseUrl.replace(/\/$/, "")}/api/v4/${networkName}/clusters/${clusterId}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Staging API cluster request failed (HTTP ${res.status}). Response: ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as StagingClusterResponse;
  if (json.type !== "cluster" || !json.cluster) {
    throw new Error("Invalid cluster response from Staging API.");
  }
  return json.cluster;
}

async function fetchStagingOperator(
  baseUrl: string,
  networkName: string,
  operatorId: number
): Promise<StagingOperatorResponse> {
  const url = `${baseUrl.replace(/\/$/, "")}/api/v4/${networkName}/operators/${operatorId}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Staging API operator request failed (HTTP ${res.status}) for operator ${operatorId}. Response: ${text.slice(0, 150)}`);
  }
  return (await res.json()) as StagingOperatorResponse;
}

/**
 * Fetch cluster financial data from the Staging REST API.
 * Uses Hoodi subgraph for DAO values (same network params).
 */
export async function getClusterFinancialDataFromStagingApi(
  clusterId: string,
  network: NetworkConfig
): Promise<ClusterFinancialData> {
  const baseUrl = network.stagingApiBaseUrl;
  const networkName = network.stagingApiNetworkName;
  if (!baseUrl || !networkName) {
    throw new Error("Network does not have Staging API configured.");
  }

  const clusterRaw = await fetchStagingCluster(baseUrl, networkName, clusterId);
  const operatorIds = clusterRaw.operators;

  const [dao, ...operatorResponses] = await Promise.all([
    getDaoValuesFromSubgraph(
      networks.find((n) => n.chainId === 560048)!.subgraphUrl,
      networks.find((n) => n.chainId === 560048)!.ssvNetworkAddress.toLowerCase()
    ),
    ...operatorIds.map((id) => fetchStagingOperator(baseUrl, networkName, id)),
  ]);

  const contractFees = network.ssvViewsAbi
    ? await getOperatorFeesFromContract(clusterRaw.ownerAddress, operatorIds, network)
    : new Map<string, bigint>();

  const operators: OperatorData[] = operatorResponses.map((op) => ({
    id: String(op.id),
    fee: contractFees.get(String(op.id)) ?? parseBigInt(op.fee),
    feeIndex: 0n,
    feeIndexBlockNumber: 0,
  }));

  const effectiveBalance = clusterRaw.effectiveBalance != null
    ? normalizeEffectiveBalance(parseBigInt(clusterRaw.effectiveBalance))
    : undefined;

  const cluster: ClusterExtended = {
    balance: parseBigInt(clusterRaw.balance),
    validatorCount: clusterRaw.validatorCount,
    networkFeeIndex: parseBigInt(clusterRaw.networkFeeIndex),
    index: parseBigInt(clusterRaw.index),
    effectiveBalance,
    feeAsset: "SSV",
  };

  return {
    cluster,
    dao,
    operators,
    blockNumber: parseNum(clusterRaw.blockNumber) || 0,
    ownerAddress: clusterRaw.ownerAddress,
    operatorIds: clusterRaw.operators,
  };
}
