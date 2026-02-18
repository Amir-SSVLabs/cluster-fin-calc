import type { ClusterFinancialData } from "@/types/cluster";
import type { NetworkConfig } from "@/config/networks";
import { getClusterFinancialData } from "@/lib/ssv-subgraph";
import {
  getClusterFinancialDataFromStagingApi,
  computeClusterIdHash,
} from "@/lib/ssv-staging-api";

export type ClusterInput =
  | { mode: "owner"; owner: string; operatorIds: number[] }
  | { mode: "clusterId"; clusterId: string };

/**
 * Fetch cluster financial data. Uses Staging REST API when network has
 * stagingApiBaseUrl (and clusterId is provided or derived from owner+operatorIds).
 */
export async function getClusterFinancialDataUnified(
  input: ClusterInput,
  network: NetworkConfig
): Promise<ClusterFinancialData> {
  if (network.stagingApiBaseUrl && network.stagingApiNetworkName) {
    const clusterId =
      input.mode === "clusterId"
        ? input.clusterId
        : computeClusterIdHash(input.owner, input.operatorIds);
    return getClusterFinancialDataFromStagingApi(clusterId, network);
  }
  if (input.mode !== "owner") {
    throw new Error("Cluster ID input is only supported for Staging network. Switch to Staging or use Owner + Operator IDs.");
  }
  return getClusterFinancialData(input.owner, input.operatorIds, network);
}
