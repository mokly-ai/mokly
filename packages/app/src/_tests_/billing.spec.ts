import type { Page } from "@playwright/test";

import { paneQuery } from "../settings/routes";

import { projectPathFor, projectQueryPathFor } from "./addresses";
import { periodEndsOn, subscribe } from "./billing";
import {
  currentWorkspaceId,
  expect,
  freshEmail,
  openDialog,
  signIn,
  test,
} from "./harness";
import { createProject } from "./project-setup";
import { holdWrite } from "./settings/held-writes";

/** The Billing pane against the real API, its real provider and its worker. */

/** The read this pane draws every fact from. */
const billingRead = "**/v1/workspaces/*/billing";

/** The write that saves the overage limit. */
const limitWrite = "**/v1/workspaces/*/billing/agent-overage-limit";

/** The plan's fact list, whichever situation drew it. */
function facts(page: Page) {
  return page.locator(".fo-facts").first();
}

/** The facts of the Team section that a workspace on Free reads. */
function teamFacts(page: Page) {
  return page
    .locator(".fo-section")
    .filter({ has: page.getByRole("heading", { name: "Team", exact: true }) })
    .locator(".fo-facts");
}

/** The facts of the agent pool, under the plan. */
function poolFacts(page: Page) {
  return page
    .locator(".fo-section")
    .filter({ has: page.getByRole("heading", { name: "Agents", exact: true }) })
    .locator(".fo-facts");
}

/** The heading of the agent pool, which the pool's address focuses. */
function poolHeading(page: Page) {
  return page
    .getByRole("dialog")
    .getByRole("heading", { name: "Agents", exact: true });
}

/** Sign one owner in with a project, and answer with both identifiers. */
async function owner(
  page: Page,
  label: string,
): Promise<{ workspaceId: string; projectId: string }> {
  await signIn(page, freshEmail(label));
  const projectId = await createProject(page, label + " Org");
  return { workspaceId: await currentWorkspaceId(page), projectId };
}

/** Open the pane over the project's viewer, where the dialog is drawn. */
async function openBilling(page: Page, projectId: string): Promise<void> {
  await openDialog(
    page,
    await projectQueryPathFor(page, projectId, "settings=billing"),
  );
}

test("the free plan names what Team costs and offers the trial", async ({
  page,
}) => {
  const { projectId } = await owner(page, "free");
  await openBilling(page, projectId);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { level: 1 })).toHaveText("Billing");
  await expect(page.getByText("Free for open-source catalogues")).toBeVisible();
  await expect(page.getByText("Every project is public.")).toBeVisible();
  // Both amounts are the verified prices the API answered with, not numbers
  // this screen holds.
  await expect(teamFacts(page)).toContainText("Editor");
  await expect(teamFacts(page)).toContainText("$20 a month");
  await expect(teamFacts(page)).toContainText("Collaborator");
  await expect(teamFacts(page)).toContainText("$5 a month");
  await expect(page.getByText("Team starts with a 7-day trial.")).toBeVisible();
  await expect(page.getByTestId("upgrade-to-team")).toBeVisible();
  await expect(page.getByText("Pricing")).toHaveCount(0);
});

test("Upgrade to Team leaves for the session Stripe hosts", async ({
  page,
}) => {
  const { projectId } = await owner(page, "checkout");
  // Stripe's own page is not served here, so the hosted address answers with a
  // document of its own; the assertion is that the browser was sent to it.
  await page.route("https://checkout.stripe.test/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<p>pay</p>",
    }),
  );
  await openBilling(page, projectId);
  const created = page.waitForResponse(
    (answer) =>
      answer.url().endsWith("/billing/checkout") &&
      answer.request().method() === "POST",
  );
  await page.getByTestId("upgrade-to-team").click();
  expect((await created).status()).toBe(201);
  await page.waitForURL(/checkout\.stripe\.test/);
});

test("a subscribed workspace reads its seats, total and renewal", async ({
  page,
}) => {
  const { workspaceId, projectId } = await owner(page, "team");
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.route("https://billing.stripe.test/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<p>portal</p>",
    }),
  );
  await openBilling(page, projectId);
  await expect(facts(page)).toContainText("Plan");
  await expect(facts(page)).toContainText("Team");
  await expect(facts(page)).toContainText("1 in use · $20 each a month");
  await expect(facts(page)).toContainText("Monthly total");
  await expect(facts(page)).toContainText("$20");
  await expect(facts(page)).toContainText("Renews");
  await expect(facts(page)).toContainText(periodEndsOn);
  await expect(page.getByText("Free for open-source catalogues")).toHaveCount(
    0,
  );
  await page.getByTestId("manage-billing").click();
  await page.waitForURL(/billing\.stripe\.test/);
});

test("Upgrade to Team keeps its label when a subscription is already live", async ({
  page,
}) => {
  const { workspaceId, projectId } = await owner(page, "live");
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  // This is the confirmation gap the API protects: Checkout already sees the
  // live subscription while this read still says Free.
  await page.route(billingRead, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const answer = await route.fetch();
    const body = (await answer.json()) as { plan: string };
    body.plan = "free";
    return route.fulfill({ response: answer, json: body });
  });
  await openBilling(page, projectId);
  const refused = page.waitForResponse(
    (answer) =>
      answer.url().endsWith("/billing/checkout") &&
      answer.request().method() === "POST",
  );
  await page.getByTestId("upgrade-to-team").click();
  expect((await refused).status()).toBe(400);
  await expect(
    page.getByText("Your subscription is still being confirmed."),
  ).toBeVisible();
  await expect(page.getByTestId("upgrade-to-team")).toHaveText(
    "Upgrade to Team",
  );
});

test("an owner saves the overage limit and reads it back at the pool's address", async ({
  page,
}) => {
  const { workspaceId, projectId } = await owner(page, "limit");
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  // A short window puts the pool below the plan, so the pool's address must
  // scroll to it. The dialog takes 90% of the height, and the plan of a
  // subscribed workspace fills the first 300 px or so of its pane. The width
  // keeps the dialog.
  await page.setViewportSize({ width: 1440, height: 320 });
  await openBilling(page, projectId);
  // One Editor's pool, none of it used, in the period that renews with the
  // subscription.
  await expect(poolFacts(page)).toContainText("0 of 1,200 used");
  await expect(poolFacts(page)).toContainText("$0 of $8 used");
  await expect(poolFacts(page)).toContainText("$0 until " + periodEndsOn);
  // Billing's own address opens at the plan, with the pool out of view.
  await expect(poolHeading(page)).not.toBeInViewport();
  const limit = page.getByLabel("Overage limit", { exact: true });
  const save = page.getByTestId("save-limit");
  await expect(limit).toHaveValue("0");
  await expect(save).toBeDisabled();

  // The owner types the amount as they write it.
  await limit.fill("$1,000");
  await expect(save).toBeEnabled();
  const release = await holdWrite(page, limitWrite, "PUT");
  const written = page.waitForResponse(
    (answer) =>
      answer.url().endsWith("/billing/agent-overage-limit") &&
      answer.request().method() === "PUT",
  );
  await save.click();
  // While the write runs, the field keeps the typed limit and waits.
  await expect(save).toHaveAttribute("aria-busy", "true");
  await expect(limit).toBeDisabled();
  await expect(limit).toHaveValue("$1,000");
  release();
  expect((await written).status()).toBe(200);
  // The pane takes the pool that the write stored and drops the typed text,
  // so the field shows the saved number and Save limit has nothing to send.
  await expect(limit).toHaveValue("1000");
  await expect(save).toHaveText("Save limit");
  await expect(save).toBeDisabled();

  // The pool's address scrolls the pool into view and focuses its heading
  // once the read settles, and the pool keeps the saved limit.
  await openDialog(
    page,
    paneQuery(await projectPathFor(page, projectId), "billing", "", "pool"),
  );
  await expect(poolHeading(page)).toBeFocused();
  await expect(poolHeading(page)).toBeInViewport();
  await expect(page.getByLabel("Overage limit", { exact: true })).toHaveValue(
    "1000",
  );
});
