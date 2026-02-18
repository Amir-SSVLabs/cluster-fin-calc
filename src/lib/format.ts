const DECIMALS = 18;

/**
 * Format wei (or smallest unit) to display string with symbol.
 * Uses 18 decimals; optional max fraction digits.
 */
export function formatWeiToDisplay(
  wei: bigint,
  decimals: number = DECIMALS,
  symbol: string = "",
  maxFractionDigits: number = 4
): string {
  if (wei === 0n) return `0${symbol ? ` ${symbol}` : ""}`;
  const divisor = 10n ** BigInt(decimals);
  const int = wei / divisor;
  const frac = wei % divisor;
  const fracNum = Number(frac) / Number(divisor);
  const combined = Number(int) + fracNum;
  const formatted = combined.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
  return symbol ? `${formatted} ${symbol}` : formatted;
}

/**
 * Format block count to days (using BLOCKS_PER_DAY).
 * For display only; actual constant lives in ssv-calc.
 */
export const BLOCKS_PER_DAY_DISPLAY = 7160;

export function formatBlocksToDays(blocks: number): string {
  const days = blocks / BLOCKS_PER_DAY_DISPLAY;
  return days.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
