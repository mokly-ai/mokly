import type { Page } from "@playwright/test";

import { workspaceCliProjectPath } from "../navigation/paths";

import { workspaceAddress } from "./addresses";
import { failWith } from "./api-responses";
import { leaveForCheckout } from "./billing";
import { failureShape } from "./fragment";
import { expect, freshEmail, open, signIn, test } from "./harness";
import { createWorkspace, setupUpgrade, visibilityOption } from "./setup-walks";

/**
 * An owner on the free plan who chose Private on a setup form starts Checkout
 * with Upgrade. Both forms draw it through the same part, so the CLI form
 * stands for both. A start that Mokly refused says why beside Upgrade, which
 * offers the same start again, and a deployment with no billing says that
 * billing opens soon, with no retry. The suite's API has billing, so the
 * refusals are the answers it cannot produce here; everything else is real.
 */

/** The request that starts Checkout, in any workspace. */
const checkoutStart = "**/v1/workspaces/*/billing/checkout";

/** Sign a new owner in, and open a new workspace's CLI form with Private. */
async function privateOnFree(page: Page, label: string): Promise<void> {
  await signIn(page, freshEmail(label));
  const workspaceId = await createWorkspace(page, `${label} Org`);
  const workspace = await workspaceAddress(page, workspaceId);
  await open(page, workspaceCliProjectPath(workspace.slug));
  await page
    .getByLabel("Repository", { exact: true })
    .fill(`gitlab.com/acme/${label}`);
  await visibilityOption(page, "Private").click();
  await expect(page.getByText("Private projects are on Team.")).toBeVisible();
}

test("a refused Upgrade says why above Try again, which starts Checkout again", async ({
  page,
}) => {
  await privateOnFree(page, "upgrade-refused");
  await failWith(page, checkoutStart, "POST", "unavailable");
  const upgrade = page.getByTestId("setup-upgrade");
  await expect(upgrade).toHaveText("Upgrade");
  await setupUpgrade(page).click();

  // The cause stands above the control, which reads the way back, and the
  // reference Mokly answered with sits beneath it. The form keeps the
  // owner's choice, and the plan still waits for Team.
  await expect(page.getByRole("alert")).toHaveText(
    "Mokly is busy. Try again in a moment.",
  );
  await expect(upgrade).toHaveText("Try again");
  expect(await failureShape(page, "setup-upgrade")).toEqual({
    causeAbove: true,
    references: 1,
    detailsBelow: true,
  });
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByTestId("create-cli-project")).toBeDisabled();

  // The same start can succeed, so Try again sends it again and the tab
  // leaves for Checkout.
  await page.unroute(checkoutStart);
  await leaveForCheckout(page, upgrade);
});

test("where billing is not configured, Upgrade says billing opens soon and offers no retry", async ({
  page,
}) => {
  await privateOnFree(page, "upgrade-opens-soon");
  await failWith(page, checkoutStart, "POST", "operation-unavailable");
  const upgrade = page.getByTestId("setup-upgrade");
  await expect(upgrade).toHaveText("Upgrade");
  await setupUpgrade(page).click();

  // Nothing failed and no press can succeed, so a polite notice stands where
  // a cause would, with no reference, and Upgrade keeps its label, disabled.
  const notice = page
    .getByRole("status")
    .filter({ hasText: "Billing opens soon." });
  await expect(notice).toBeVisible();
  const above = await notice.evaluate((node: Element) => {
    const control = document.querySelector('[data-testid="setup-upgrade"]');
    return (
      control !== null &&
      (node.compareDocumentPosition(control) &
        Node.DOCUMENT_POSITION_FOLLOWING) !==
        0
    );
  });
  expect(above, "the notice stands above Upgrade").toBe(true);
  await expect(upgrade).toHaveText("Upgrade");
  await expect(upgrade).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect(await failureShape(page, "setup-upgrade")).toEqual({
    causeAbove: false,
    references: 0,
    detailsBelow: false,
  });
  await expect(page.getByTestId("create-cli-project")).toBeDisabled();
});
