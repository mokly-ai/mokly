import type { Page } from "@playwright/test";

import { workspaceSettingsPathFor } from "./addresses";
import { subscribe } from "./billing";
import { installedRepository } from "./database-fixture";
import { expect, test } from "./harness";
import { chooseRepository, repositoryField } from "./project-setup";
import { visibilityOption, walkToRepositoryStep } from "./setup-walks";

/**
 * On a phone, Open billing replaces the repository step with the full-screen
 * Billing route, and the tab records the step first. A Checkout landing there
 * confirms the plan as the pane always does, then gives the reader the step
 * back in place of the landing.
 */

/** How often a Checkout return asks for the plan again while it waits. */
const confirmIntervalMs = 2_000;

/** Open the Billing route from the step's plan line, as a phone does. */
async function openBilling(page: Page, billing: string): Promise<void> {
  await page.getByRole("button", { name: "Open billing" }).click();
  await page.waitForURL((url) => url.pathname === billing);
  await expect(
    page.getByRole("heading", { level: 1, name: "Billing" }),
  ).toBeVisible();
}

test("a compact Checkout landing gives the reader the step back", async ({
  page,
}) => {
  const { workspaceId, step } = await walkToRepositoryStep(
    page,
    "compact-return",
  );
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();

  // Leaving Checkout returns to the step at once, still on the free plan.
  await openBilling(page, billing);
  await page.goto(`${billing}?checkout=cancelled`);
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByTestId("create-project")).toBeDisabled();

  // A payment returns there once a read reports Team.
  await openBilling(page, billing);
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.clock.fastForward(confirmIntervalMs);
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText("Private projects are on Team.")).toHaveCount(0);
  await expect(page.getByTestId("create-project")).toBeEnabled();
});
