import type { Page } from "@playwright/test";

import { workspaceCliProjectPath } from "../navigation/paths";

import { workspaceAddress, workspaceSettingsPathFor } from "./addresses";
import { leaveForCheckout, subscribe } from "./billing";
import { installedRepository } from "./database-fixture";
import { expect, freshEmail, open, signIn, test } from "./harness";
import { chooseRepository, repositoryField } from "./project-setup";
import {
  createWorkspace,
  visibilityOption,
  walkToRepositoryStep,
} from "./setup-walks";

/**
 * On a phone, Open billing replaces the setup form with the full-screen
 * Billing route, and the tab records the form first. The route's bar goes
 * back to the form, named by its title. A Checkout started there keeps the
 * form, so its landing confirms the plan as the pane always does, then gives
 * the reader the form back in place of the landing.
 */

/** How often a Checkout return asks for the plan again while it waits. */
const confirmIntervalMs = 2_000;

/** Open the Billing route from the form's plan line, as a phone does. */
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
  await leaveForCheckout(page);
  await page.goto(`${billing}?checkout=cancelled`);
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByTestId("create-project")).toBeDisabled();

  // A payment returns there once a read reports Team.
  await openBilling(page, billing);
  await leaveForCheckout(page);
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

test("the compact Billing route goes back to the step that opened it, named by its title", async ({
  page,
}) => {
  const { workspaceId, step } = await walkToRepositoryStep(page, "back-step");
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();
  await openBilling(page, billing);

  const back = page.getByRole("link", { name: "Choose a repository" });
  await expect(back).toHaveAttribute("href", step);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();

  // The way back undid the entry that Open billing pushed, so Forward is the
  // route again, which still goes back to the step.
  await page.goForward();
  await expect(page).toHaveURL((url) => url.pathname === billing);
  await expect(back).toHaveAttribute("href", step);
});

test("the compact Billing route goes back to the CLI form that opened it, named by its title", async ({
  page,
}) => {
  await signIn(page, freshEmail("back-cli"));
  const workspaceId = await createWorkspace(page, "Back Cli Org");
  const workspace = await workspaceAddress(page, workspaceId);
  const form = workspaceCliProjectPath(workspace.slug);
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  const repository = page.getByLabel("Repository", { exact: true });
  await open(page, form);
  await repository.fill("gitlab.com/acme/way-back");
  await visibilityOption(page, "Private").click();
  await openBilling(page, billing);

  const back = page.getByRole("link", { name: "Publish with the CLI" });
  await expect(back).toHaveAttribute("href", form);
  await back.click();
  await expect(page).toHaveURL(
    (url) => url.pathname === form && url.search === "",
  );
  await expect(repository).toHaveValue("gitlab.com/acme/way-back");
  await expect(visibilityOption(page, "Private")).toBeChecked();
});
