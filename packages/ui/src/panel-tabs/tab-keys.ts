/** The keys that move between the tabs of a tab list. */
const KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/**
 * The index of the tab that a key names, from the index of the tab that it
 * starts from: the tab before or after, which wraps, or the first or the
 * last. The list runs from left to right, or in a `rightToLeft` one from
 * right to left, and an arrow names the tab on its side. A key that moves
 * nothing, and a list without tabs, name none.
 */
export function keyedTab(
  key: string,
  index: number,
  count: number,
  rightToLeft = false,
): number | undefined {
  if (!KEYS.has(key) || count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const from = Math.max(index, 0);
  const after = key === (rightToLeft ? "ArrowLeft" : "ArrowRight");
  return (from + (after ? 1 : count - 1)) % count;
}
