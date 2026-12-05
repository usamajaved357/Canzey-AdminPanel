/**
 * Prices are Iraqi dinars (IQD), matching the app and the backend.
 * 25000 -> "IQD 25,000", 7.5 -> "IQD 7.5". Empty values show as "IQD 0".
 */
export function formatIQD(value) {
  const n = Number.parseFloat(value);
  const amount = Number.isFinite(n) ? n : 0;
  return `IQD ${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
