import type { Page } from "@playwright/test";

import { workspaceSettingsPathFor } from "./addresses";
import { leaveForCheckout, subscribe } from "./billing";
import { installedRepository } from "./database-fixture";
import { expect, open, readyScreen, test } from "./harness";
import { chooseRepository, repositoryField } from "./project-setup";
import { visibilityOption, walkToRepositoryStep } from "./setup-walks";

/**
 * On a phone, each Checkout returns through its own record, made as it
 * starts, which holds the page that this visit of the Billing route came
 * from, or no page. Its landing keeps the record until the return ends, so
 * the page survives a reload, a delayed confirmation and a change of width.
 */

/** How often a Checkout return asks for the plan again while it waits. */
const confirmIntervalMs = 2_000;

/** How long the pane waits for the webhook before it says it is delayed. */
const confirmWindowMs = 30_000;

/** The way back that names the repository step. */
function backToStep(page: Page) {
  return page.getByRole("link", { name: "Choose a repository" });
}

/**
 * Walk a new owner to the repository step, choose Private, open Billing from
 * the step's plan line and leave for Checkout from there, so the Checkout
 * keeps the step. A workspace with a project hands a landing that has no page
 * to return to over to that project on a wide surface, so `withProject`
 * creates one first, from the CLI form.
 */
async function checkoutFromStep(
  page: Page,
  label: string,
  withProject = false,
): Promise<{ workspaceId: string; step: string; billing: string }> {
  const { workspaceId, step } = await walkToRepositoryStep(page, label);
  if (withProject) {
    await open(page, `${step}/cli`);
    await page
      .getByLabel("Repository", { exact: true })
      .fill(`gitlab.com/acme/${label}`);
    await expect(page.getByLabel("Project slug")).toHaveValue(label);
    await page.getByTestId("create-cli-project").click();
    await readyScreen(page, "account-project-created");
    await open(page, step);
  }
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();
  await page.getByRole("button", { name: "Open billing" }).click();
  await page.waitForURL((url) => url.pathname === billing);
  await leaveForCheckout(page);
  return { workspaceId, step, billing };
}

/** The step, back in the tab with the reader's answers. */
async function expectStep(page: Page, step: string): Promise<void> {
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
}

test("a delayed compact landing goes back to the step where its Checkout started", async ({
  page,
}) => {
  const { step, billing } = await checkoutFromStep(page, "delayed-back");
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await expect(backToStep(page)).toHaveAttribute("href", step);

  await page.clock.fastForward(confirmWindowMs + 1);
  await expect(
    page.getByText("Still confirming your subscription"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await backToStep(page).click();
  await expectStep(page, step);
});

test("a reload during the compact confirmation still returns to the step", async ({
  page,
}) => {
  const { workspaceId, step, billing } = await checkoutFromStep(
    page,
    "reload-back",
  );
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await expect(backToStep(page)).toHaveAttribute("href", step);

  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.clock.fastForward(confirmIntervalMs);
  await expectStep(page, step);
  await expect(page.getByTestId("create-project")).toBeEnabled();
});

test("a change of width during the compact confirmation keeps the step", async ({
  page,
}) => {
  const { workspaceId, step, billing } = await checkoutFromStep(
    page,
    "widened-back",
    true,
  );
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();

  // The wide surface draws the pane as the dialog over the step, which goes
  // on confirming the plan there.
  await page.setViewportSize({ width: 1280, height: 844 });
  const dialog = page.getByRole("dialog");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === step && url.searchParams.get("settings") === "billing",
  );
  await expect(dialog.getByText("Confirming your subscription…")).toBeVisible();
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.clock.fastForward(confirmIntervalMs);
  await expect(dialog.locator(".fo-facts").first()).toContainText("Team");
  await page.getByTestId("close-settings").click();
  await expect(dialog).toHaveCount(0);
  await expectStep(page, step);
});

test("Billing from the settings index goes back to Settings, and its Checkout returns to no older page", async ({
  page,
}) => {
  const { workspaceId, step } = await walkToRepositoryStep(page, "index-back");
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();
  // Billing from the step records the step, and goes back to it. Its Checkout
  // keeps the step, and the reader leaves Stripe without a landing.
  await page.getByRole("button", { name: "Open billing" }).click();
  await expect(backToStep(page)).toHaveAttribute("href", step);
  await leaveForCheckout(page);

  // The settings index opens Billing as a visit of its own.
  await open(page, "/settings");
  await page
    .locator(".content-list-row")
    .filter({ has: page.getByText("Billing", { exact: true }) })
    .getByRole("link")
    .click();
  await page.waitForURL((url) => url.pathname === billing);
  const settings = page.getByRole("link", { name: "Settings" });
  await expect(settings).toHaveAttribute("href", "/settings");
  await expect(backToStep(page)).toHaveCount(0);

  // Its Checkout keeps no page in place of the step, so leaving Checkout
  // lands on the pane.
  await leaveForCheckout(page);
  await page.goto(`${billing}?checkout=cancelled`);
  await expect(page.getByTestId("upgrade-to-team")).toBeVisible();
  await expect(page).toHaveURL(
    (url) => url.pathname === billing && url.search === "",
  );
  await expect(settings).toHaveAttribute("href", "/settings");
});
