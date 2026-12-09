import type { Locator, Page } from "@playwright/test";

import { workspaceCliProjectPath } from "../navigation/paths";

import { workspaceAddress, workspaceSettingsPathFor } from "./addresses";
import { leaveForCheckout, subscribe } from "./billing";
import { installedRepository } from "./database-fixture";
import { expect, freshEmail, open, signIn, test } from "./harness";
import { chooseRepository, repositoryField } from "./project-setup";
import {
  createWorkspace,
  setupUpgrade,
  visibilityOption,
  walkToRepositoryStep,
} from "./setup-walks";

/**
 * On a phone, a setup form's Upgrade leaves for Checkout, and the tab records
 * the form first. The Checkout landing's full-screen Billing route confirms
 * the plan as the pane always does, its bar goes back to the form, named by
 * its title, and once a read reports Team the reader gets the form back in
 * place of the landing. A Billing route that the dialog's address handed over
 * from the form, and that widens, gets the dialog over the form back.
 */

/** How often a Checkout return asks for the plan again while it waits. */
const confirmIntervalMs = 2_000;

/**
 * Sign a new owner in, and fill a new workspace's CLI form with Private. The
 * workspace has no project and no installation, so its own destination is
 * the install step, never the form.
 */
async function privateCliForm(
  page: Page,
  label: string,
): Promise<{ form: string; billing: string; repository: Locator }> {
  await signIn(page, freshEmail(label));
  const workspaceId = await createWorkspace(page, `${label} Org`);
  const workspace = await workspaceAddress(page, workspaceId);
  const form = workspaceCliProjectPath(workspace.slug);
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  const repository = page.getByLabel("Repository", { exact: true });
  await open(page, form);
  await repository.fill(`gitlab.com/acme/${label}`);
  await visibilityOption(page, "Private").click();
  return { form, billing, repository };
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
  await leaveForCheckout(page, setupUpgrade(page));
  await page.goto(`${billing}?checkout=cancelled`);
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByTestId("create-project")).toBeDisabled();

  // A payment returns there once a read reports Team.
  await leaveForCheckout(page, setupUpgrade(page));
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

test("the compact Billing route of a Checkout landing goes back to the step that started it, named by its title", async ({
  page,
}) => {
  const { workspaceId, step } = await walkToRepositoryStep(page, "back-step");
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();
  // The step's Upgrade is the way to the Billing route from the step: its
  // Checkout keeps the step, and its landing is the route.
  await leaveForCheckout(page, setupUpgrade(page));
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();

  const back = page.getByRole("link", { name: "Choose a repository" });
  await expect(back).toHaveAttribute("href", step);
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
});

test("the compact Billing route of a Checkout landing goes back to the CLI form that started it, named by its title", async ({
  page,
}) => {
  const { form, billing, repository } = await privateCliForm(page, "back-cli");
  await leaveForCheckout(page, setupUpgrade(page));
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();

  const back = page.getByRole("link", { name: "Publish with the CLI" });
  await expect(back).toHaveAttribute("href", form);
  await back.click();
  await expect(page).toHaveURL(
    (url) => url.pathname === form && url.search === "",
  );
  await expect(repository).toHaveValue("gitlab.com/acme/back-cli");
  await expect(visibilityOption(page, "Private")).toBeChecked();
});

test("a compact Billing route that widens opens the dialog over the CLI form that opened it", async ({
  page,
}) => {
  const { form, billing, repository } = await privateCliForm(
    page,
    "widened-cli",
  );
  // No control on the form opens Billing over it any more, so the reader
  // opens the pane by the dialog's address over the form, which the compact
  // surface hands over to the full-screen route.
  await page.goto(`${form}?settings=billing`);
  await page.waitForURL((url) => url.pathname === billing);
  await expect(
    page.getByRole("heading", { level: 1, name: "Billing" }),
  ).toBeVisible();

  // The wide surface draws the pane as the dialog over the form, not over
  // the workspace's own destination.
  await page.setViewportSize({ width: 1280, height: 844 });
  const dialog = page.getByRole("dialog");
  await expect(page).toHaveURL(
    (url) => url.pathname === form && url.search === "?settings=billing",
  );
  await expect(dialog.getByRole("heading", { level: 1 })).toHaveText("Billing");

  // Close gives the reader the form back, with its answers.
  await page.getByTestId("close-settings").click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => url.pathname === form && url.search === "",
  );
  await expect(repository).toHaveValue("gitlab.com/acme/widened-cli");
  await expect(visibilityOption(page, "Private")).toBeChecked();
});
