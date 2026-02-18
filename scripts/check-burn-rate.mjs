/**
 * Fetch cluster data for owner + operators on Hoodi and loop until Cluster Burn Rate is non-zero.
 * Usage: node scripts/check-burn-rate.mjs
 */

const OWNER = "0x1b69A8a1f89b0AE8B06A9B985818615E4E935233";
const OPERATOR_IDS = [26, 36, 40, 41];

const HOODI = {
  subgraphUrl: "https://api.studio.thegraph.com/query/71118/ssv-network-hoodi/version/latest",
  ssvNetworkAddress: "0x58410bef803ecd7e63b23664c586a6db72daf59c",
};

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
      minimumLiquidationCollateral
      minimumLiquidationCollateralSSV
      liquidationThreshold
      liquidationThresholdSSV
    }
    operators(where: { id_in: $operatorIds }) {
      id
      fee
    }
    cluster(id: $clusterId) {
      balance
      validatorCount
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

/** Some subgraphs return effectiveBalance in ETH units (e.g. 96); normalize to wei. */
function normalizeEffectiveBalance(value) {
  const WEI_THRESHOLD = 10n ** 15n;
  if (value > 0n && value < WEI_THRESHOLD) {
    return value * 10n ** 18n;
  }
  return value;
}

function computeBurnRate(data) {
  const { cluster, dao, operators } = data;
  const sumOperatorFees = operators.reduce((acc, op) => acc + op.fee, 0n);
  const networkFee = dao.networkFee;
  const feeSum = sumOperatorFees + networkFee;

  const isEthMode =
    cluster.feeAsset === "ETH" &&
    cluster.effectiveBalance != null &&
    cluster.effectiveBalance > 0n;

  if (isEthMode && cluster.effectiveBalance != null) {
    const ETH_32 = 32n * 10n ** 18n;
    return (feeSum * cluster.effectiveBalance) / ETH_32;
  }

  const validatorCount = cluster.validatorCount || 1;
  return feeSum * BigInt(validatorCount);
}

async function fetchCluster() {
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
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  if (!json.data) throw new Error("No data returned from subgraph");
  if (!json.data.cluster) throw new Error("Cluster not found.");
  if (!json.data.daovalues) throw new Error("DAO values not found.");
  if (!json.data.operators?.length || json.data.operators.length !== operatorIdsStr.length) {
    throw new Error("Invalid operator set: one or more operator IDs not found.");
  }

  const cluster = {
    balance: parseBigInt(json.data.cluster.balance),
    validatorCount: parseNum(json.data.cluster.validatorCount),
    effectiveBalance: json.data.cluster.effectiveBalance != null ? normalizeEffectiveBalance(parseBigInt(json.data.cluster.effectiveBalance)) : undefined,
    feeAsset: json.data.cluster.feeAsset === "ETH" || json.data.cluster.feeAsset === "SSV" ? json.data.cluster.feeAsset : undefined,
  };

  const dao = {
    networkFee: parseBigInt(json.data.daovalues.networkFee),
    minimumLiquidationCollateral: parseBigInt(json.data.daovalues.minimumLiquidationCollateral),
    minimumLiquidationCollateralSSV: parseBigInt(json.data.daovalues.minimumLiquidationCollateralSSV),
    liquidationThreshold: parseNum(json.data.daovalues.liquidationThreshold),
    liquidationThresholdSSV: parseNum(json.data.daovalues.liquidationThresholdSSV),
  };

  const operators = json.data.operators.map((op) => ({
    id: op.id,
    fee: parseBigInt(op.fee),
  }));

  return { cluster, dao, operators };
}

const maxAttempts = 30;
const delayMs = 3000;
const DEBUG = process.env.DEBUG === "1";

async function main() {
  console.log(`Owner: ${OWNER}`);
  console.log(`Operators: ${OPERATOR_IDS.join(", ")}`);
  console.log(`Network: Hoodi`);
  console.log(`Looping until Cluster Burn Rate is non-zero (max ${maxAttempts} attempts, ${delayMs / 1000}s apart)...\n`);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const data = await fetchCluster();
      const burnRate = computeBurnRate(data);
      const displayRate = Number(burnRate) / 1e18;

      if (DEBUG) {
        console.log("Raw data:", {
          validatorCount: data.cluster.validatorCount,
          feeAsset: data.cluster.feeAsset,
          effectiveBalance: data.cluster.effectiveBalance?.toString(),
          networkFee: data.dao.networkFee.toString(),
          operatorFees: data.operators.map((o) => ({ id: o.id, fee: o.fee.toString() })),
        });
      }

      console.log(`Attempt ${attempt}: Cluster Burn Rate = ${displayRate} (raw: ${burnRate})`);

      if (burnRate > 0n) {
        console.log("\nDone. Cluster Burn Rate is non-zero.");
        console.log(`Burn rate (human): ${displayRate}`);
        console.log(`Mode: ${data.cluster.feeAsset === "ETH" ? "ETH" : "SSV"}, Validators: ${data.cluster.validatorCount}`);
        process.exit(0);
      }
    } catch (e) {
      console.log(`Attempt ${attempt}: Error - ${e.message}`);
    }

    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  console.log("\nMax attempts reached. Burn rate remained 0.");
  process.exit(1);
}

main();
