import type { Abi } from "viem";
import ssvViewsHoodiAbi from "@/abi/ssv-views-hoodi.json";

export interface NetworkConfig {
  chainId: number;
  name: string;
  subgraphUrl: string;
  ssvNetworkAddress: string;
  rpcUrl: string;
  /** SSVNetworkViews contract; if omitted, getBalance uses ssvNetworkAddress */
  ssvViewsAddress?: string;
  /** Optional contract ABI per network (e.g. Hoodi SSV Views); used for getBalance and other reads */
  ssvViewsAbi?: Abi;
  /** When set, cluster/operators are fetched from this REST API (Staging); path /api/v4/{networkName}/clusters/{clusterId} */
  stagingApiBaseUrl?: string;
  /** Network name for staging API path (e.g. "hoodi") */
  stagingApiNetworkName?: string;
}

export const networks: NetworkConfig[] = [
  {
    chainId: 1,
    name: "Ethereum Mainnet",
    subgraphUrl: "https://api.studio.thegraph.com/query/71118/ssv-network/version/latest",
    ssvNetworkAddress: "0x9d65ff81a3c488d585bbfb0bfe3c7707c7917f54",
    rpcUrl: "https://eth.llamarpc.com",
  },
  {
    chainId: 560048,
    name: "Hoodi Testnet",
    subgraphUrl: "https://api.studio.thegraph.com/query/71118/ssv-network-hoodi/version/latest",
    ssvNetworkAddress: "0x58410bef803ecd7e63b23664c586a6db72daf59c",
    rpcUrl: "https://rpc.hoodi.ethpandaops.io",
    ssvViewsAddress: "0x5AdDb3f1529C5ec70D77400499eE4bbF328368fe",
    ssvViewsAbi: ssvViewsHoodiAbi as Abi,
  },
  {
    chainId: 560049,
    name: "Staging",
    subgraphUrl: "https://api.studio.thegraph.com/query/71118/ssv-network-hoodi/version/latest",
    ssvNetworkAddress: "0x92c71f0A9823789f72BAEBB2BFE39e897bDd26bd",
    rpcUrl: "https://rpc.hoodi.ethpandaops.io",
    ssvViewsAddress: "0x92c71f0A9823789f72BAEBB2BFE39e897bDd26bd",
    ssvViewsAbi: ssvViewsHoodiAbi as Abi,
    stagingApiBaseUrl: "https://api.stage.ops.ssvlabsinternal.com",
    stagingApiNetworkName: "hoodi",
  },
];

export function getNetworkByChainId(chainId: number): NetworkConfig | undefined {
  return networks.find((n) => n.chainId === chainId);
}
