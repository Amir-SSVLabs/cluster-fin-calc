/**
 * Fetch cluster for screenshot inputs (Hoodi, owner 0x1b69..., ops 26,36,40,41)
 * and print metrics to verify against competitor screenshot.
 * Usage: node scripts/verify-screenshot-metrics.mjs
 */

const OWNER = "0x1b69A8a1f89b0AE8B06A9B985818615E4E935233";
const OPERATOR_IDS = [26, 36, 40, 41];

const HOODI = {
  subgraphUrl: "https://api.studio.thegraph.com/query/71118/ssv-network-hoodi/version/latest",
  ssvNetworkAddress: "0x58410bef803ecd7e63b23664c586a6db72daf59c",
};

const BLOCKS_PER_DAY = 7160;
const ETH_32 = 32n * 10n ** 18n;

function buildClusterId(owner, operatorIds) {
  const normalized = owner.trim().toLowerCase();
  const sorted = [...operatorIds].sort((a, b) => a - b);
  return `${normalized}-${sorted.join("-")}`;
}

const QUERY = `
  query ClusterFinancial($clusterId: String!, $daoId: String!, $operatorIds: [String!]!) {
    _meta { block { number } }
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

function parseBigInt(s) {
  if (s == null || s === "") return 0n;
  try {
    return BigInt(s);
  } catch {
    return 0n;
  }
}

function parseNum(s) {
  if (s == null || s === "") return 0;
  const n = parseInt(s, 10);
  return Number.isNaN(n) ? 0 : n;
}

function normalizeEffectiveBalance(value) {
  const WEI_THRESHOLD = 10n ** 15n;
  if (value > 0n && value < WEI_THRESHOLD) {
    return value * 10n ** 18n;
  }
  return value;
}

function weiToEth(wei) {
  return Number(wei) / 1e18;
}

async function main() {
  const clusterId = buildClusterId(OWNER, OPERATOR_IDS);
  const daoId = HOODI.ssvNetworkAddress.toLowerCase();
  const operatorIdsStr = OPERATOR_IDS.map(String).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  const res = await fetch(HOODI.subgraphUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: QUERY,
      variables: { clusterId, daoId, operatorIds: operatorIdsStr },
    }),
  });

  const json = await res.json();
  if (json.errors?.length) {
    console.error("Subgraph errors:", json.errors);
    process.exit(1);
  }
  if (!json.data?.cluster) {
    console.error("Cluster not found. Check owner and operator IDs.");
    process.exit(1);
  }
  if (!json.data.daovalues) {
    console.error("DAO values not found.");
    process.exit(1);
  }

  const raw = json.data;
  const balance = parseBigInt(raw.cluster.balance);
  const effectiveBalanceRaw = raw.cluster.effectiveBalance != null ? parseBigInt(raw.cluster.effectiveBalance) : null;
  const effectiveBalance = effectiveBalanceRaw != null ? normalizeEffectiveBalance(effectiveBalanceRaw) : 0n;

  const networkFee = parseBigInt(raw.daovalues.networkFee);
  const minimumLiquidationCollateral = parseBigInt(raw.daovalues.minimumLiquidationCollateral);
  const liquidationThreshold = parseNum(raw.daovalues.liquidationThreshold);

  const operators = raw.operators.map((op) => ({ id: op.id, fee: parseBigInt(op.fee) }));
  const sumOperatorFees = operators.reduce((acc, op) => acc + op.fee, 0n);
  const feeSum = sumOperatorFees + networkFee;

  const burnRatePerBlock = (feeSum * effectiveBalance) / ETH_32;
  const dynamicLc = burnRatePerBlock * BigInt(liquidationThreshold);
  const liquidationCollateral = dynamicLc > minimumLiquidationCollateral ? dynamicLc : minimumLiquidationCollateral;
  const residualBalance = balance - liquidationCollateral;
  const runwayBlocks = burnRatePerBlock > 0n ? residualBalance / burnRatePerBlock : 0n;
  const runwayDays = Number(runwayBlocks) / BLOCKS_PER_DAY;

  const ebEth = weiToEth(effectiveBalance);
  const lbScale = ebEth / 32;
  const operatorAnnualEth = weiToEth(sumOperatorFees);
  const operatorTotalEth = operatorAnnualEth * lbScale;
  const networkAnnualEth = weiToEth(networkFee);
  const networkTotalEth = networkAnnualEth * lbScale;

  console.log("--- Screenshot verification (Hoodi, owner 0x1b69..., ops 26,36,40,41) ---\n");
  console.log("Effective Balance*:", ebEth, "ETH");
  console.log("Balance*:", weiToEth(balance), "ETH", "(" + balance.toString() + " wei)");
  console.log("Burn Rate:", weiToEth(burnRatePerBlock), "ETH/block");
  console.log("Operator Fees: Annual", operatorAnnualEth, "| LB Scale", ebEth, "EB = x" + lbScale, "| Total", operatorTotalEth);
  console.log("Network Fee: Annual", networkAnnualEth, "| LB Scale", ebEth, "EB = x" + lbScale, "| Total", networkTotalEth);
  console.log("Liquidation Collateral:", weiToEth(liquidationCollateral), "ETH", "(" + liquidationCollateral.toString() + " wei)");
  console.log("Runway:", runwayDays.toFixed(2), "days", "(" + runwayBlocks.toString() + " blocks)");
  console.log("\nOperators:");
  for (const op of operators.sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10))) {
    const opPerBlock = (op.fee * effectiveBalance) / ETH_32;
    console.log("  #" + op.id + ":", weiToEth(op.fee), "ETH", "(" + weiToEth(opPerBlock), "ETH/block)");
  }
  console.log("\n--- Compare to screenshot: Effective Balance 96, Balance ~0.00977..., Burn ~0.000000000027 ETH/block, Runway ~77.27 days ---");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
