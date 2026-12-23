import type { NavigationLink, NavigationRow } from "@mokly/ui/catalogue-tree";

/** Entry links in tree order, including those in closed disclosures. */
export function navEntryLinks(
  rows: readonly NavigationRow[],
): NavigationLink[] {
  return rows.flatMap((row) =>
    row.kind === "folder" ? navEntryLinks(row.rows) : [row.link],
  );
}

/** Find the next filtered entry from the current row or the start of the step. */
export function navEntryStep(
  entries: readonly NavigationLink[],
  direction: 1 | -1,
  historical: boolean,
): NavigationLink | undefined {
  // A variant uses its parent's row. Prefer the matching snapshot side when
  // the catalogue has a current and a removed row at the same path.
  const sameSide = entries.findIndex(
    ({ current, removed }) => current && removed === historical,
  );
  const current =
    sameSide === -1 ? entries.findIndex((entry) => entry.current) : sameSide;
  const start =
    current === -1
      ? direction === 1
        ? 0
        : entries.length - 1
      : current + direction;
  for (
    let index = start;
    index >= 0 && index < entries.length;
    index += direction
  ) {
    const entry = entries[index];
    if (entry && !entry.hidden) return entry;
  }
  return undefined;
}
