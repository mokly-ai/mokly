import type { Page } from "@playwright/test";

import { expect } from "../harness";

/**
 * Make a key through the create modal with the choices it starts with,
 * leaving its secret on screen.
 */
export async function makeKey(page: Page, name: string): Promise<void> {
  await page.getByTestId("new-key").click();
  await page.getByLabel("Key name").fill(name);
  await page.getByTestId("create-key").click();
  await expect(page.getByTestId("copy-key")).toBeVisible();
}

/** One row's own three-dot trigger, named for the row. */
export function rowMenu(page: Page, name: string) {
  return page.getByRole("button", { name: "Actions for " + name });
}

/** Choose Revoke from one row's own three-dot menu. */
export async function chooseRevoke(page: Page, name: string): Promise<void> {
  await rowMenu(page, name).click();
  await page.getByRole("menuitem", { name: "Revoke", exact: true }).click();
}
