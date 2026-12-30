import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { branches, pullRequests } from "../fixtures/publications";
import { sydneyThread, threadCopy, threads } from "../fixtures/threads";

import type { Viewport } from "./catalogue-paths";

const fullKeys = /^↑\s*↓\s*Move\s*↵\s*Open\s*esc\s*Close$/;
const closeKeys = /^esc\s*Close$/;

/** The rows of one group of the palette, in order. */
function rowsOf(page: Page, group: string) {
  return page
    .getByRole("list", { name: group, exact: true })
    .getByRole("listitem");
}

/**
 * The loaded Threads tab: the default branch and each thread with its branch,
 * then each branch and pull request that belongs to no thread. The thread that
 * the reader is on says Current and is no link.
 */
export async function expectThreadsTab(page: Page): Promise<void> {
  const own = rowsOf(page, threadCopy.title);
  await expect(own).toHaveCount(threads.length + 1);
  await expect(own.first()).toContainText("main");
  for (const [index, thread] of threads.entries()) {
    const row = own.nth(index + 1);
    await expect(row).toContainText(thread.title);
    await expect(row).toContainText(thread.branch);
  }
  const current = own.filter({ hasText: "Current" });
  await expect(current).toHaveCount(1);
  await expect(current).toContainText(sydneyThread.title);
  await expect(current.getByRole("link")).toHaveCount(0);
  await expect(own.getByRole("link")).toHaveCount(threads.length);

  const taken = new Set(["main", ...threads.map(({ branch }) => branch)]);
  const loose = [
    ...branches.map(({ name }) => name).filter((name) => !taken.has(name)),
    ...pullRequests.map(({ name }) => name),
  ];
  const rows = rowsOf(page, threadCopy.palette.add);
  await expect(rows).toHaveCount(loose.length);
  await expect(rows.getByRole("link")).toHaveCount(loose.length);
  for (const name of loose)
    await expect(rows.filter({ hasText: name }), name).toHaveCount(1);
  // A ready reference opens its publication, and one with nothing ready its
  // view sandbox.
  for (const ref of pullRequests)
    await expect(
      rows.filter({ hasText: ref.name }).getByRole("link"),
      ref.name,
    ).toHaveAttribute(
      "data-mokly-link",
      ref.ready
        ? "app/viewer/pull-request"
        : "app/viewer/pull-request/live/starting",
    );
}

/**
 * The palette's search takes the focus with no ring of its own, and the key
 * strip names Move and Open only while a row is active. A phone draws no keys
 * and no active row.
 */
export async function expectPaletteKeys(
  page: Page,
  viewport: Viewport,
  active: boolean,
): Promise<void> {
  const strip = page
    .locator(".fo-viewer-panel-body ~ .fo-panel-keys:last-child")
    .filter({ visible: true });
  const outlined = await page
    .locator(".fo-palette-results")
    .getByRole("listitem")
    .evaluateAll(
      (rows) =>
        rows.filter((row) => getComputedStyle(row).outlineStyle === "solid")
          .length,
    );
  if (viewport === "mobile") {
    await expect(page.locator(".fo-panel-keys")).toHaveCount(0);
    expect(outlined).toBe(0);
    return;
  }
  expect(outlined).toBe(active ? 1 : 0);
  await expect(strip).toHaveText(active ? fullKeys : closeKeys, {
    useInnerText: true,
  });
  const search = page.getByRole("textbox", { name: "Search", exact: true });
  await expect(search).toBeEnabled();
  await search.focus();
  await expect(search).toBeFocused();
  const frame = search.locator("..");
  await expect(frame).toHaveCSS("box-shadow", "none");
  await expect(frame).toHaveCSS("outline-style", "none");
}
