/** The keys that move between the tabs of a tab list. */
const KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/**
 * The index of the tab that a key names, from the index of the selected one:
 * the tab before or after, which wraps, or the first or the last. A key that
 * moves nothing, and a list without tabs, name none.
 */
export function keyedTab(
  key: string,
  index: number,
  count: number,
): number | undefined {
  if (!KEYS.has(key) || count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const from = Math.max(index, 0);
  return (from + (key === "ArrowRight" ? 1 : count - 1)) % count;
}
