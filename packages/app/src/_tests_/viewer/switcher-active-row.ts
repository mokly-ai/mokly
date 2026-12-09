import type { Locator } from "@playwright/test";

import { expect } from "../harness";

export const searchName = "Find a branch or pull request";
export const referencesName = "Branches and pull requests";
export const closeKeys = /^esc\s*Close$/;
export const moveOpenCloseKeys = /^↑\s*↓\s*Move\s*↵\s*Open\s*esc\s*Close$/;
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

export function row(panel: Locator, name: string | RegExp): Locator {
  return panel.getByRole("option", { name });
}

export function rowFrame(option: Locator): Locator {
  return option.locator("xpath=ancestor::li[1]");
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
      const target = panel.locator(`[id=${JSON.stringify(id ?? "")}]`);
      return active.and(target).count();
    }, `the search names the ${name} option`)
    .toBe(1);
  await expect(active).toHaveAttribute("aria-selected", "true");
  const activeFrame = rowFrame(active);
  await expect(activeFrame).toHaveAttribute("role", "none");
  await expect(activeFrame).toHaveCSS("outline-style", "solid");
  await expect(activeFrame).toHaveCSS("outline-width", "2px");
  await expect(activeFrame).toHaveCSS("outline-offset", "-2px");
  for (const other of listedNames.filter((listed) => listed !== name)) {
    const option = row(panel, other);
    await expect(option).toHaveAttribute("aria-selected", "false");
    await expect(rowFrame(option)).toHaveCSS("outline-style", "none");
  }
}
