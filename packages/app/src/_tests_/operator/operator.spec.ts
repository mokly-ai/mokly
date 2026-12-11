import {
  expect,
  freshEmail,
  open,
  readyScreen,
  signIn,
  test,
} from "../harness";
import { createProject, createWorkspaceThroughApi } from "../project-setup";
import { openAccountMenu } from "../viewer/support";

import { operatorEmail } from "./identity";
import {
  fillUsers,
  recordLinks,
  settled,
  signInAsOperator,
  signInOperator,
  unknownId,
} from "./support";

/*
 * The operator section at `/admin` on a wide surface: a full page with its
 * own bar and rail. Every test signs in for
 * itself; only the suite's one operator address is an operator.
 */

test("a signed-in reader who is not an operator meets the app's not-found screen at every operator address", async ({
  page,
}) => {
  const operatorReads: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/v1/operator")) operatorReads.push(path);
  });
  await signIn(page, freshEmail("not-operator"));
  for (const address of [
    "/admin",
    "/admin/users",
    "/admin/users/" + unknownId(),
    "/admin/workspaces",
    "/admin/workspaces/" + unknownId(),
  ]) {
    await page.goto(address);
    const recovery = page.locator('[data-mkc-screen="recovery-not-found"]');
    await expect(recovery).toBeVisible();
    await expect(
      recovery.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeVisible();
    await expect(page.getByText("Operator")).toHaveCount(0);
    expect(new URL(page.url()).pathname).toBe(address);
  }
  expect(operatorReads).toEqual([]);
});

test("a signed-out reader of an operator address signs in and returns to it", async ({
  page,
}) => {
  const address = "/admin/users?search=nobody-at-all";
  await page.goto(address);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/sign-in" &&
      url.searchParams.get("returnTo") === address,
  );
  await signInOperator(page, address, "operator-users");
  await expect(page.getByLabel("Search by email")).toHaveValue("nobody-at-all");
  await expect(
    page.getByRole("heading", { name: "No matching users" }),
  ).toBeVisible();
});

test("Operator in an operator's account menu opens the overview as a full page, and Back to Mokly opens the dashboard", async ({
  page,
}) => {
  await signInAsOperator(page);
  await createProject(page, "Operator Menu Org");
  await page.getByTestId("open-project").click();
  const menu = await openAccountMenu(page);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Settings",
    "Operator",
    "Docs",
    "Changelog",
    "Sign out",
  ]);
  await menu.getByRole("menuitem", { name: "Operator", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin");
  // A page of its own: no dialog over the viewer, and a bar that names the
  // section and leads back to Mokly.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const bar = page.getByRole("banner");
  await expect(bar).toContainText("Operator");
  // The rail's foot names who is signed in.
  await expect(page.getByText("Signed in as", { exact: true })).toBeVisible();
  await expect(page.getByText(operatorEmail, { exact: true })).toBeVisible();
  const home = bar.getByRole("link", { name: "Back to Mokly" });
  await expect(home).toHaveAttribute("href", "/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
  const rail = page.getByRole("navigation", { name: "Operator sections" });
  await expect(rail.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "Daily history" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Overview · Mokly");

  await rail.getByRole("link", { name: "Workspaces" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/admin/workspaces");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Workspaces",
  );

  await home.click();
  await expect(page).toHaveURL((url) => !url.pathname.startsWith("/admin"));
  await expect(bar.getByText("Operator", { exact: true })).toHaveCount(0);
});

test("a search, Next page and the browser's back step walk the user list one page at a time", async ({
  page,
}) => {
  const prefix = `paged-${Date.now()}-`;
  fillUsers(prefix, 51);
  await signInOperator(page, "/admin/users", "operator-users");
  await settled(page);
  const field = page.getByLabel("Search by email");
  await field.fill(prefix);
  // The search reaches the address once typing stops, and the list read for
  // it replaces the unsearched one from then on.
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("search") === prefix,
  );
  const rows = recordLinks(page, "/admin/users");
  // Newest first: the last account stored leads the first page.
  await expect(rows.first()).toContainText(prefix + "051@example.com");
  await expect(rows).toHaveCount(50);

  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.has("cursor"));
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(prefix + "001@example.com");
  await expect(rows.first()).toContainText("Not recorded");
  await expect(page.getByRole("button", { name: "Next page" })).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL((url) => !url.searchParams.has("cursor"));
  await expect(rows).toHaveCount(50);
  await expect(field).toHaveValue(prefix);
  await expect(page.getByRole("button", { name: "Next page" })).toBeVisible();

  await field.fill(prefix + "none");
  await expect(
    page.getByRole("heading", { name: "No matching users" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(field).toHaveValue("");
  await expect(page).toHaveURL((url) => !url.searchParams.has("search"));
  await expect(rows.first()).toBeVisible();
});

test("a workspace row opens the workspace, a member opens the user, and an unknown record leads back to its list", async ({
  page,
}) => {
  const name = `Operator Detail ${Date.now()}`;
  await signInOperator(page, "/admin/workspaces", "operator-workspaces");
  await createWorkspaceThroughApi(page, name);
  await page.getByLabel("Search by name or address").fill(name);
  await expect(page).toHaveURL(
    (url) => url.searchParams.get("search") === name,
  );
  const workspace = recordLinks(page, "/admin/workspaces").filter({
    hasText: name,
  });
  await expect(workspace).toHaveCount(1);
  await expect(recordLinks(page, "/admin/workspaces")).toHaveCount(1);
  await workspace.click();
  await readyScreen(page, "operator-workspace");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  // On a wide page, the header leads back to the list it came from.
  await expect(
    page.getByRole("main").getByRole("link", { name: "Workspaces" }),
  ).toHaveAttribute("href", "/admin/workspaces");
  await expect(page.getByText("No projects yet.")).toBeVisible();
  const rail = page.getByRole("navigation", { name: "Operator sections" });
  await expect(rail.getByRole("link", { name: "Workspaces" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await recordLinks(page, "/admin/users").click();
  await readyScreen(page, "operator-user");
  await expect(
    page.getByRole("heading", { name: operatorEmail }),
  ).toBeVisible();
  await expect(
    recordLinks(page, "/admin/workspaces").filter({ hasText: name }),
  ).toHaveCount(1);

  for (const [address, title, back, list] of [
    [
      "/admin/users/" + unknownId(),
      "This user is unavailable",
      "Back to users",
      "/admin/users",
    ],
    [
      "/admin/workspaces/not-a-workspace",
      "This workspace is unavailable",
      "Back to workspaces",
      "/admin/workspaces",
    ],
  ] as const) {
    await open(page, address);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: back }).click();
    await expect(page).toHaveURL((url) => url.pathname === list);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});
