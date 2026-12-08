import type { Page } from "@playwright/test";

import { createWorkspacePath } from "../navigation/paths";

import { workspaceSettingsPathFor } from "./addresses";
import { leaveForCheckout, subscribe } from "./billing";
import {
  downgradeToFree,
  installedRepository,
  upgradeToTeam,
} from "./database-fixture";
import {
  expect,
  freshEmail,
  open,
  openDialog,
  ready,
  readyScreen,
  signIn,
  test,
} from "./harness";
import { apiOrigin } from "./origins";
import {
  chooseRepository,
  createProject,
  repositoryField,
} from "./project-setup";
import {
  createWorkspace,
  visibilityOption,
  walkToRepositoryStep,
} from "./setup-walks";

/**
 * The repository step keeps the reader's answers in the tab, and each
 * Checkout that the Billing pane starts keeps the page beneath the pane, so
 * an owner who leaves the step for Checkout comes back to it, filled, with
 * the plan confirmed over it. The record keeps the dialog's project too, so
 * the plan confirmed is that of the workspace whose Checkout ended.
 */

/** How often a Checkout return asks for the plan again while it waits. */
const confirmIntervalMs = 2_000;

/** The pane's fact list, whichever situation drew it. */
function facts(page: Page) {
  return page.locator(".fo-facts").first();
}

/** The workspace that one project belongs to, read from the real API. */
async function workspaceOf(page: Page, projectId: string): Promise<string> {
  return page.evaluate(
    async ([origin, id]) => {
      const answer = await fetch(`${origin}/v1/projects/${id}`, {
        credentials: "include",
      });
      if (!answer.ok) throw new Error(`project read failed: ${answer.status}`);
      return ((await answer.json()) as { workspaceId: string }).workspaceId;
    },
    [apiOrigin, projectId] as const,
  );
}

test("the step keeps its answers across a reload until it creates the project", async ({
  page,
}) => {
  const { step } = await walkToRepositoryStep(page, "setup-draft");
  await chooseRepository(page);
  await page.getByLabel("Config path").fill("site/mokly.config.json");
  await expect(page.getByLabel("Project slug")).not.toHaveValue("");
  await page.getByLabel("Project slug").fill("kept-site");
  await visibilityOption(page, "Private").click();

  await page.reload();
  await ready(page);
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(page.getByLabel("Config path")).toHaveValue(
    "site/mokly.config.json",
  );
  await expect(page.getByLabel("Project slug")).toHaveValue("kept-site");
  await expect(visibilityOption(page, "Private")).toBeChecked();

  // Creating the project forgets the answers, so the step opens untouched.
  await visibilityOption(page, "Public").click();
  await page.getByTestId("create-project").click();
  await readyScreen(page, "account-project-created");
  await open(page, step);
  await expect(repositoryField(page)).toContainText("Choose a repository");
  await expect(page.getByLabel("Config path")).toHaveValue("mokly.config.json");
  await expect(visibilityOption(page, "Public")).toBeChecked();
});

test("a reload keeps the Private the step showed on Team after the plan falls back to Free", async ({
  page,
}) => {
  const { workspaceId } = await walkToRepositoryStep(
    page,
    "kept-visibility",
    upgradeToTeam,
  );
  await chooseRepository(page);
  // The reader leaves the choice at the Team plan's Private.
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByTestId("create-project")).toBeEnabled();

  downgradeToFree(workspaceId);
  await page.reload();
  await ready(page);
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText("Private projects are on Team.")).toBeVisible();
  await expect(page.getByTestId("create-project")).toBeDisabled();
});

test("a Checkout landing returns to the step that opened Billing, with the plan confirmed over it", async ({
  page,
}) => {
  const { workspaceId, step } = await walkToRepositoryStep(
    page,
    "checkout-return",
  );
  // A workspace with a project hands an unrecorded landing to that project,
  // so the landing reaches the step only through the tab's record.
  await open(page, `${step}/cli`);
  await page
    .getByLabel("Repository", { exact: true })
    .fill("gitlab.com/acme/first");
  await expect(page.getByLabel("Project slug")).toHaveValue("first");
  await page.getByTestId("create-cli-project").click();
  await readyScreen(page, "account-project-created");
  await open(page, step);
  await chooseRepository(page);
  await visibilityOption(page, "Private").click();
  await page.getByRole("button", { name: "Open billing" }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { level: 1 }),
  ).toHaveText("Billing");
  // The dialog names its pane while it reads its scope. Upgrade to Team draws
  // once that read has answered, and pressing it records the step for this
  // Checkout as the tab leaves for Stripe.
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await leaveForCheckout(page);

  // Stripe's page is not served here, so the tab goes where Stripe would send
  // it after a payment: the return address the API builds names only the pane.
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === step && url.searchParams.get("settings") === "billing",
  );
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.clock.fastForward(confirmIntervalMs);
  await expect(facts(page)).toContainText("Team");
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "?settings=billing",
  );

  // The step beneath kept its answers, and Private no longer waits on the plan.
  await page.getByTestId("close-settings").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(repositoryField(page)).toContainText(installedRepository);
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText("Private projects are on Team.")).toHaveCount(0);
  await page.getByTestId("create-project").click();
  await readyScreen(page, "account-project-created");
  await expect(page.locator(".fo-facts")).toContainText("Private");
});

test("a Checkout landing confirms the workspace that the dialog's project named, over the page that opened Billing", async ({
  page,
}) => {
  await signIn(page, freshEmail("checkout-scope"));
  // The first workspace is the one the dialog reads over a page that names
  // neither a workspace nor a project. Its plan stays Free.
  await createWorkspace(page, "Scope First Org");
  const projectId = await createProject(page, "Scope Second Org");
  const workspaceId = await workspaceOf(page, projectId);
  // Create a workspace has no workspace of its own, so the dialog's project
  // gives the Billing pane the second workspace.
  await openDialog(
    page,
    `${createWorkspacePath}?settings=billing&settingsProject=${projectId}`,
  );
  // Upgrade to Team draws once the dialog's scope has answered, and pressing
  // it records the page, with the dialog's project, for this Checkout.
  const billing = await workspaceSettingsPathFor(page, workspaceId, "billing");
  await leaveForCheckout(page);

  // Checkout ends for the second workspace, whose pane the API's return
  // address names.
  await page.clock.install();
  await page.goto(`${billing}?checkout=success`);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === createWorkspacePath &&
      url.searchParams.get("settingsProject") === projectId &&
      url.searchParams.get("settings") === "billing",
  );
  await expect(page.getByText("Confirming your subscription…")).toBeVisible();
  await subscribe(page, workspaceId, { status: "active", editors: 1 });
  await page.clock.fastForward(confirmIntervalMs);
  await expect(facts(page)).toContainText("Team");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === createWorkspacePath &&
      url.search === `?settings=billing&settingsProject=${projectId}`,
  );
});
