# App Info: SSV QA Tool

## Overview
A small React + Wagmi QA utility for inspecting SSV clusters. Users select a network, enter a cluster ID or cluster hash, and the app fetches API + on-chain data to display snapshot state, metrics, and raw call logs. A Contract Explorer page exists as a placeholder.

## Primary Users
- QA engineers validating cluster state and metrics
- Protocol engineers debugging contract/API consistency

## Architecture (High Level)
- Frontend: Vite + React + TypeScript
- Wallet/Chain: Wagmi + RainbowKit
- Data Fetching/Cache: React Query
- On-chain reads: viem via Wagmi public client
- API reads: SSV API (per-network base URL)

## Data Flow
1. User selects network and enters cluster ID or hash.
2. `useClusterData` parses input or resolves owner/operator IDs via API.
3. Cluster snapshot is scanned from chain events/state.
4. Network fee + cluster-specific reads are performed via `SSVNetworkViews`.
5. Metrics are computed and rendered in UI sections (cards, snapshot, actions, logs).

## Key Modules
- `src/App.tsx`: App shell, providers, routing between pages.
- `src/pages/ClusterExplorer.tsx`: Main workflow UI.
- `src/pages/ContractExplorer.tsx`: Placeholder for future.
- `src/hooks/useClusterData.ts`: Core logic for fetching/parsing cluster data.
- `src/lib/cluster/*`: Cluster parsing and snapshot scanning.
- `src/config/*`: Network configs, contract addresses, ABIs.
- `src/components/*`: UI panels, metrics cards, actions, and logs.

## Core Functions (Engineer Focus)
- Cluster input handling
  - Accepts owner+operator IDs or 0x hash input.
  - Hash input triggers API lookup to resolve owner + operator IDs.
- Snapshot scan
  - Uses deployment block + contract address to reconstruct cluster state.
- On-chain reads
  - Reads network fee and cluster state via `SSVNetworkViews` contract.
  - Attempts `getBalance` then falls back to `getBalanceSSV` if needed.
  - Detects ETH vs SSV cluster mode using `getEffectiveBalance`.
- Metrics computation
  - Balance, burn rate, liquidation status, runway blocks.
  - Calculates max withdraw for a 20-block runway.
- Logs and observability
  - Records raw calls and API calls in a table for debugging.

## External Interfaces
- API: `${apiBaseUrl}/api/v4/hoodi/clusters/{clusterHash}`
- Contracts: `SSVNetwork`, `SSVNetworkViews` from network config

## Error Handling
- Network config missing -> user-visible error.
- API/contract failures -> error banner and log entries.
- Empty/new cluster detection -> metrics show empty state.

## Extension Points
- Add Contract Explorer features in `src/pages/ContractExplorer.tsx`.
- Add new networks in `src/config/wagmi`.
- Expand metrics or add actions in `src/components/ActionsPanel`.

## Notes
- Supports both SSV and ETH cluster modes.
- Assumes correct ABI per environment; fallback logic handles older contracts.
