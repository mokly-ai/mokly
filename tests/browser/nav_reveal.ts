/**
 * Reveal catalogue rows inside closed folders. The shell default closes each
 * folder off the active route, so a test opens a row's folders before it
 * clicks the row, the same gesture a reader uses.
 */

import type { Page } from "@playwright/test";

/** The selector of one entry's catalogue row, by its path. */
export function navRowSelector(entryPath: string): string {
  return `a[data-nav-row][data-route="${entryPath}/index.html"]`;
}

/** Open each closed folder that holds a row, the outermost first. */
export async function revealNavRow(page: Page, row: string): Promise<void> {
  const closed = page.locator(`nav.mbk-nav details:not([open]):has(${row})`);
  while ((await closed.count()) > 0)
    await closed.first().locator(":scope > summary").click();
}

/** Open one entry through its catalogue row, revealing the row first. */
export async function openNavRow(page: Page, entryPath: string): Promise<void> {
  const row = navRowSelector(entryPath);
  await revealNavRow(page, row);
  await page.locator(`nav.mbk-nav ${row}`).click();
}
