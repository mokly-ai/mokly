import type { Locator } from "@playwright/test";

import { expect } from "../harness";

export const searchName = "Find a branch or pull request";
export const scrollingTopics = [
  "topic-1",
  "topic-2",
  "topic-3",
  ...Array.from(
    { length: 12 },
    (_, index) => `topic-extra-${String(index + 1).padStart(2, "0")}`,
  ),
];
export const rowNames = ["main", ...scrollingTopics];

export function row(panel: Locator, name: string): Locator {
  return panel.getByRole("listitem").filter({ hasText: name });
}

export async function expectActiveRow(
  panel: Locator,
  search: Locator,
  name: string,
  listedNames: readonly string[] = rowNames,
): Promise<void> {
  await expect(search).toBeFocused();
  const active = row(panel, name);
  await expect
    .poll(async () => {
      const id = await search.getAttribute("aria-activedescendant");
      return id ? active.locator(`[id=${JSON.stringify(id)}]`).count() : 0;
    }, `the search names a descendant of ${name}`)
    .toBe(1);
  await expect(active).toHaveCSS("outline-style", "solid");
  await expect(active).toHaveCSS("outline-width", "2px");
  await expect(active).toHaveCSS("outline-offset", "-2px");
  for (const other of listedNames.filter((listed) => listed !== name)) {
    await expect(row(panel, other)).toHaveCSS("outline-style", "none");
  }
}
