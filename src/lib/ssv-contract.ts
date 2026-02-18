import { createPublicClient, http, type Address } from "viem";
import type { ClusterExtended } from "@/types/cluster";
import type { NetworkConfig } from "@/config/networks";

/** Cluster struct for getBalance: (validatorCount, networkFeeIndex, index, active, balance) */
const SSV_VIEWS_GET_BALANCE_ABI = [
  {
    name: "getBalance",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "clusterOwner", type: "address" },
      { name: "operatorIds", type: "uint64[]" },
      {
        name: "cluster",
        type: "tuple",
        components: [
          { name: "validatorCount", type: "uint32" },
          { name: "networkFeeIndex", type: "uint64" },
          { name: "index", type: "uint64" },
          { name: "active", type: "bool" },
          { name: "balance", type: "uint256" },
        ],
      },
    ],
    outputs: [{ name: "balance", type: "uint256" }],
  },
] as const;

/**
 * Build the cluster struct expected by SSV getBalance(owner, operatorIds, cluster).
 * Uses snapshot balance in the struct; the contract returns the updated balance.
 */
function buildClusterStruct(cluster: ClusterExtended): {
  validatorCount: number;
  networkFeeIndex: bigint;
  index: bigint;
  active: boolean;
  balance: bigint;
} {
  const active = (cluster.validatorCount ?? 0) > 0;
  return {
    validatorCount: cluster.validatorCount ?? 0,
    networkFeeIndex: cluster.networkFeeIndex ?? 0n,
    index: cluster.index ?? 0n,
    active,
    balance: cluster.balance,
  };
}

/** Asset type from getClusterAssetType: 0 = SSV, 1 = ETH */
const CLUSTER_ASSET_TYPE_SSV = 0;

/**
 * Fetch the updated cluster balance from the SSVNetworkViews contract.
 * When the network uses ssvViewsAbi (Hoodi/Staging), calls getClusterAssetType first:
 * 0 = SSV → getBalanceSSV, 1 = ETH → getBalance.
 */
export async function getClusterBalance(
  owner: string,
  operatorIds: number[],
  clusterSnapshot: ClusterExtended,
  network: NetworkConfig
): Promise<bigint> {
  const client = createPublicClient({
    transport: http(network.rpcUrl),
  });

  const contractAddress = (network.ssvViewsAddress ?? network.ssvNetworkAddress) as Address;
  const cluster = buildClusterStruct(clusterSnapshot);
  const operatorIdsBigInt = operatorIds.map((id) => BigInt(id));
  const abi = network.ssvViewsAbi ?? SSV_VIEWS_GET_BALANCE_ABI;

  const viewsAbi = network.ssvViewsAbi;
  if (viewsAbi) {
    const assetType = await client.readContract({
      address: contractAddress,
      abi: viewsAbi,
      functionName: "getClusterAssetType",
      args: [owner as Address, operatorIdsBigInt],
    });
    const value = typeof assetType === "bigint" ? assetType : BigInt(assetType as string | number);
    const functionName = value === BigInt(CLUSTER_ASSET_TYPE_SSV) ? "getBalanceSSV" as const : "getBalance" as const;
    const balance = await client.readContract({
      address: contractAddress,
      abi: viewsAbi,
      functionName,
      args: [owner as Address, operatorIdsBigInt, cluster],
    });
    return typeof balance === "bigint" ? balance : BigInt(balance as string | number);
  }

  const balance = await client.readContract({
    address: contractAddress,
    abi,
    functionName: "getBalance",
    args: [owner as Address, operatorIdsBigInt, cluster],
  });
  return typeof balance === "bigint" ? balance : BigInt(balance as string | number);
}

/**
 * Fetch current operator fees from the contract. When the network uses ssvViewsAbi,
 * calls getClusterAssetType first: 0 = SSV → getOperatorFeeSSV per operator, 1 = ETH → getOperatorFee.
 * Returns a map of operator id (string) to fee (bigint).
 */
export async function getOperatorFeesFromContract(
  owner: string,
  operatorIds: number[],
  network: NetworkConfig
): Promise<Map<string, bigint>> {
  const viewsAbi = network.ssvViewsAbi;
  if (!viewsAbi) return new Map();

  const client = createPublicClient({
    transport: http(network.rpcUrl),
  });
  const contractAddress = (network.ssvViewsAddress ?? network.ssvNetworkAddress) as Address;
  const operatorIdsBigInt = operatorIds.map((id) => BigInt(id));

  const assetType = await client.readContract({
    address: contractAddress,
    abi: viewsAbi,
    functionName: "getClusterAssetType",
    args: [owner as Address, operatorIdsBigInt],
  });
  const value = typeof assetType === "bigint" ? assetType : BigInt(assetType as string | number);
  const useSsv = value === BigInt(CLUSTER_ASSET_TYPE_SSV);
  const functionName = useSsv ? ("getOperatorFeeSSV" as const) : ("getOperatorFee" as const);

  const fees = new Map<string, bigint>();
  await Promise.all(
    operatorIds.map(async (id) => {
      const fee = await client.readContract({
        address: contractAddress,
        abi: viewsAbi,
        functionName,
        args: [BigInt(id)],
      });
      const feeBigInt = typeof fee === "bigint" ? fee : BigInt(fee as string | number);
      fees.set(String(id), feeBigInt);
    })
  );
  return fees;
}

/**
 * Fetch burn rate from the SSV Views contract (getBurnRate or getBurnRateSSV).
 * Only available when network uses ssvViewsAbi (e.g. Hoodi, Staging).
 * Uses getClusterAssetType: 0 = SSV → getBurnRateSSV, 1 = ETH → getBurnRate.
 * Returns null when ssvViewsAbi is not set.
 */
export async function getBurnRateFromContract(
  owner: string,
  operatorIds: number[],
  clusterSnapshot: ClusterExtended,
  network: NetworkConfig
): Promise<bigint | null> {
  const viewsAbi = network.ssvViewsAbi;
  if (!viewsAbi) return null;

  const client = createPublicClient({
    transport: http(network.rpcUrl),
  });
  const contractAddress = (network.ssvViewsAddress ?? network.ssvNetworkAddress) as Address;
  const cluster = buildClusterStruct(clusterSnapshot);
  const operatorIdsBigInt = operatorIds.map((id) => BigInt(id));

  const assetType = await client.readContract({
    address: contractAddress,
    abi: viewsAbi,
    functionName: "getClusterAssetType",
    args: [owner as Address, operatorIdsBigInt],
  });
  const value = typeof assetType === "bigint" ? assetType : BigInt(assetType as string | number);
  const functionName = value === BigInt(CLUSTER_ASSET_TYPE_SSV) ? "getBurnRateSSV" as const : "getBurnRate" as const;

  const burnRate = await client.readContract({
    address: contractAddress,
    abi: viewsAbi,
    functionName,
    args: [owner as Address, operatorIdsBigInt, cluster],
  });
  return typeof burnRate === "bigint" ? burnRate : BigInt(burnRate as string | number);
}
