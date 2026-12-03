import type { Page } from "@playwright/test";

import { workspaceAddress } from "./addresses";
import { installedRepository, upgradeToTeam } from "./database-fixture";
import {
  currentWorkspaceId,
  expect,
  freshEmail,
  open,
  readyScreen,
  signIn,
  test,
} from "./harness";
import { addMember, switchSession } from "./members";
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
 * Both setup forms choose who can open the new project's publications. The
 * choice starts at the plan's default, and Private on the free plan waits for
 * Team: an owner opens Billing over the form, and everyone else is asked to
 * find an owner. Every project is created against the real API.
 */

/** The line under Private, in the visibility modal's words. */
const onlyMembers =
  "Only project members will be able to open this project’s publications.";
const privateOnTeam = "Private projects are on Team.";
const askAnOwner = "Ask an owner to upgrade to Team.";

/** The request that creates a project in one workspace, once it answers. */
function projectCreated(page: Page, workspaceId: string) {
  return page.waitForResponse(
    (answer) =>
      answer.request().method() === "POST" &&
      new URL(answer.url()).pathname ===
        `/v1/workspaces/${workspaceId}/projects`,
  );
}

test("a free owner who chooses Private opens Billing over the step", async ({
  page,
}) => {
  const { step } = await walkToRepositoryStep(page, "private-owner");
  await chooseRepository(page);
  await expect(page.getByTestId("create-project")).toBeEnabled();

  await visibilityOption(page, "Private").click();
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText(onlyMembers)).toBeVisible();
  await expect(page.getByText(privateOnTeam)).toBeVisible();
  await expect(page.getByText(askAnOwner)).toHaveCount(0);
  await expect(page.getByTestId("create-project")).toBeDisabled();

  await page.getByRole("button", { name: "Open billing" }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === step && url.searchParams.get("settings") === "billing",
  );
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { level: 1 })).toHaveText("Billing");
  await expect(dialog.getByTestId("upgrade-to-team")).toBeVisible();
  // The dialog is drawn over the step, which Close returns to as it was.
  await page.getByTestId("close-settings").click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(
    (url) => url.pathname === step && url.search === "",
  );
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(repositoryField(page)).toContainText(installedRepository);
});

test("a free member who chooses Private is asked to find an owner", async ({
  page,
}) => {
  await signIn(page, freshEmail("private-member-owner"));
  await createProject(page, "Private Member Org");
  const workspaceId = await currentWorkspaceId(page);
  const member = await addMember(
    page,
    workspaceId,
    freshEmail("private-member"),
    "member",
  );
  await switchSession(page, member);
  const workspace = await workspaceAddress(page, workspaceId);
  await open(page, `${workspace.path}/-/new`);
  await chooseRepository(page);
  await expect(page.getByTestId("create-project")).toBeEnabled();

  await visibilityOption(page, "Private").click();
  await expect(page.getByText(privateOnTeam)).toBeVisible();
  await expect(page.getByText(askAnOwner)).toBeVisible();
  await expect(page.getByRole("button", { name: "Open billing" })).toHaveCount(
    0,
  );
  await expect(page.getByTestId("create-project")).toBeDisabled();
});

test("a Team workspace starts at Private and creates a private project", async ({
  page,
}) => {
  const { workspaceId } = await walkToRepositoryStep(
    page,
    "team-private",
    upgradeToTeam,
  );
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText(onlyMembers)).toBeVisible();
  await expect(page.getByText(privateOnTeam)).toHaveCount(0);

  await chooseRepository(page);
  const created = projectCreated(page, workspaceId);
  await page.getByTestId("create-project").click();
  expect((await created).request().postDataJSON()).toMatchObject({
    visibility: "private",
  });
  await readyScreen(page, "account-project-created");
  await expect(page.locator(".fo-facts")).toContainText("Private");
});

test("the CLI form chooses who opens the project as the repository step does", async ({
  page,
}) => {
  await signIn(page, freshEmail("cli-visibility"));
  const workspaceId = await createWorkspace(page, "Cli Visibility Org");
  const workspace = await workspaceAddress(page, workspaceId);
  const form = `${workspace.path}/-/new/cli`;
  const repository = page.getByLabel("Repository", { exact: true });
  const slug = page.getByLabel("Project slug");
  await open(page, form);
  await expect(visibilityOption(page, "Public")).toBeChecked();
  await repository.fill("gitlab.com/acme/visible");
  await expect(slug).toHaveValue("visible");
  await slug.fill("visible-site");

  await visibilityOption(page, "Private").click();
  await expect(page.getByText(privateOnTeam)).toBeVisible();
  await expect(page.getByTestId("create-cli-project")).toBeDisabled();
  await page.getByRole("button", { name: "Open billing" }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { level: 1 }),
  ).toHaveText("Billing");
  await expect(page).toHaveURL((url) => url.pathname === form);

  // The form opens again with the answers the reader left in the tab, the
  // edited slug among them, and Private still waits for Team.
  await open(page, form);
  await expect(repository).toHaveValue("gitlab.com/acme/visible");
  await expect(slug).toHaveValue("visible-site");
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText(privateOnTeam)).toBeVisible();
  await expect(page.getByTestId("create-cli-project")).toBeDisabled();

  // On Team, Private waits for nothing, and the form creates what it shows.
  upgradeToTeam(workspaceId);
  await open(page, form);
  await expect(repository).toHaveValue("gitlab.com/acme/visible");
  await expect(visibilityOption(page, "Private")).toBeChecked();
  await expect(page.getByText(privateOnTeam)).toHaveCount(0);
  await visibilityOption(page, "Public").click();
  const created = projectCreated(page, workspaceId);
  await page.getByTestId("create-cli-project").click();
  expect((await created).request().postDataJSON()).toMatchObject({
    repository: "gitlab.com/acme/visible",
    slug: "visible-site",
    visibility: "public",
  });
  await readyScreen(page, "account-project-created");
  await expect(page.locator(".fo-facts")).toContainText("Public");

  // Creating the project forgets the answers, so the form opens untouched,
  // at the Team plan's Private. Its wait holds empty fields too, so the form
  // is read first.
  await open(page, form);
  await expect(repository).toBeEditable();
  await expect(repository).toHaveValue("");
  await expect(slug).toHaveValue("");
  await expect(visibilityOption(page, "Private")).toBeChecked();
});
