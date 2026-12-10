import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import { projectName } from "../../screens/account/project-name";
import { branchPathFor } from "../addresses";
import { agentSession } from "../data/agent-fixtures";
import { installedRepository } from "../database-fixture";
import { expect, open, test } from "../harness";
import { repositoryRoot } from "../root";

import { minutesAgo, startDouble } from "./new-branch-doubles";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * New branch's + joined to the publication pill, and the New branch dialog
 * that it opens. The suite's API runs no branch sandbox, so `agent-routes.ts`
 * answers the agent routes, the proposed name, the start branches and the
 * start, and patches the reads that let the reader start a branch.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/b3");

/** The agent routes of a reader on `main`, whose agent branch runs live. */
function startingDouble(page: Page, projectId: string) {
  return startDouble(page, projectId, "main", [
    { name: "main", default: true, committedAt: minutesAgo(3 * 24 * 60) },
    { name: "feature/cards", default: false, committedAt: minutesAgo(40) },
    { name: "alex/copy", default: false, committedAt: minutesAgo(125) },
  ]);
}

test("New branch's + opens the dialog, whose Start from list picks the start branch and whose Create starts the branch, on desktop and on a phone", async ({
  page,
}) => {
  const made = await publishedProject(page, "new-branch");
  const { double, start } = await startingDouble(page, made.projectId);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  const plus = page.getByRole("button", { name: "New branch" });
  const dialog = page.getByRole("dialog", { name: "New branch" });

  await test.step("at the address of an agent branch's publication the pill says the publication's state, and the + stands beside it", async () => {
    // The stage shows that publication, not the live screens of the branch.
    await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
      /^main, Ready · [^,]+, [0-9a-f]{7}$/,
    );
    await expect(plus).toHaveAttribute("aria-haspopup", "dialog");
  });

  await test.step("the + opens the dialog with the shown branch and the proposed name", async () => {
    await plus.click();
    await expect(
      dialog.getByRole("button", { name: "Start from main" }),
    ).toBeVisible();
    await expect(dialog.getByText("octocat/lisbon-7k2q")).toBeVisible();
    await expect(
      dialog.getByText(projectName(installedRepository), { exact: true }),
    ).toBeVisible();
  });

  await test.step("the Start from list lists the default branch once, then the others newest first, and searches through the route", async () => {
    await dialog.getByRole("button", { name: "Start from main" }).click();
    const list = page.getByRole("listbox", { name: "Start from" });
    await expect(list.getByRole("option")).toHaveText([
      /^main\s*Default/,
      /^feature\/cards\s*40m/,
      /^alex\/copy\s*2h/,
    ]);
    await page.getByRole("combobox", { name: "Search branches" }).fill("cards");
    await expect(list.getByRole("option")).toHaveText([/^feature\/cards/]);
    expect(start.searches.at(-1)).toBe("cards");
    await list.getByRole("option", { name: /feature\/cards/ }).click();
    await expect(
      dialog.getByRole("button", { name: "Start from feature/cards" }),
    ).toBeVisible();
  });

  const field = dialog.getByRole("textbox", { name: "Message Claude" });
  await test.step("a start at the workspace's limit keeps the message and names the running branches around Create", async () => {
    start.refuse = {
      reason: "agent-sandbox-limit",
      data: {
        branches: [
          {
            branch: { ...double.branch, id: "busy", name: "alex/porto-3fd1" },
            session: agentSession({ title: "Cards", agentBranchId: "busy" }),
          },
        ],
      },
    };
    await field.fill("Give the cards one height");
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "Two branches are running turns in this workspace. Try again when a turn ends.",
    );
    await expect(
      dialog.getByRole("list", { name: "Branches running turns" }),
    ).toContainText("alex/porto-3fd1");
    await expect(field).toHaveValue("Give the cards one height");
    await page.screenshot({ path: resolve(screenshots, "dialog-desktop.png") });
  });

  await test.step("Create starts the branch with the proposed name, the model and the effort that the reader picked, and shows the new branch", async () => {
    // A pick changes its own part of the choice and closes the menu.
    const model = dialog.getByRole("button", { name: /^Model and effort:/ });
    await model.click();
    await page.getByRole("menuitem", { name: "Sonnet", exact: true }).click();
    await expect(model).toHaveAccessibleName("Model and effort: Sonnet, High");
    await model.click();
    await page.getByRole("menuitem", { name: "Low", exact: true }).click();
    await expect(model).toHaveAccessibleName("Model and effort: Sonnet, Low");
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/branches\?branch=octocat%2Flisbon-7k2q$/);
    expect(start.bodies.at(-1)).toEqual({
      startBranch: "feature/cards",
      message: "Give the cards one height",
      model: "sonnet",
      effort: "low",
      name: "octocat/lisbon-7k2q",
    });
  });

  await test.step("on a phone the + stays joined to the compact pill and opens the dialog as a sheet with Close", async () => {
    await page.goBack();
    await publishedViewerReady(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("viewer-more")).toBeVisible();
    await page.screenshot({ path: resolve(screenshots, "bar-phone.png") });
    await plus.click();
    await expect(field).toBeVisible();
    await page.screenshot({ path: resolve(screenshots, "dialog-phone.png") });
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(plus).toBeFocused();
  });
});

test("the dialog shows the sign-in notice in place of its field and its foot while Mokly cannot use the reader's GitHub token", async ({
  page,
}) => {
  const made = await publishedProject(page, "new-branch-sign-in");
  const { double } = await startingDouble(page, made.projectId);
  double.tokenUsable = false;
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  await page.getByRole("button", { name: "New branch" }).click();
  const dialog = page.getByRole("dialog", { name: "New branch" });
  await expect(dialog.getByText("Your GitHub sign-in has ended")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("textbox", { name: "Message Claude" }),
  ).toHaveCount(0);
  await page.screenshot({ path: resolve(screenshots, "dialog-sign-in.png") });
});

test("a keyboard reader retries a failed Start from list, starts from the bar's branch on the search's second page, and Back leaves the dialog behind", async ({
  page,
}) => {
  const made = await publishedProject(page, "new-branch-keys");
  // 120 newer branches hold the bar's name, so a search of it with 100 names
  // a page lists `release/2` itself on its second page.
  const newer = Array.from({ length: 120 }, (_, index) => ({
    name: `release/2-fix-${String(120 - index).padStart(3, "0")}`,
    default: false,
    committedAt: minutesAgo(10 + index),
  }));
  const { start } = await startDouble(page, made.projectId, "release/2", [
    { name: "main", default: true, committedAt: minutesAgo(3 * 24 * 60) },
    ...newer,
    { name: "release/2", default: false, committedAt: minutesAgo(9_000) },
  ]);
  start.refuseReads = 1;
  await page.setViewportSize({ width: 1440, height: 900 });
  const releasePage = await branchPathFor(page, made.projectId, "release/2");
  await open(page, releasePage);
  const plus = page.getByRole("button", { name: "New branch" });
  const dialog = page.getByRole("dialog", { name: "New branch" });
  const list = page.getByRole("listbox", { name: "Start from" });
  const search = page.getByRole("combobox", { name: "Search branches" });
  const field = dialog.getByRole("textbox", { name: "Message Claude" });

  await test.step("the first read of Start from fails, and the reader retries it from the keyboard alone", async () => {
    await plus.click();
    const control = dialog.getByRole("button", {
      name: "Start from",
      exact: true,
    });
    await control.focus();
    await page.keyboard.press("Enter");
    await expect(search).toBeFocused();
    await expect(list.getByRole("option", { name: "Try again" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(list.getByRole("option", { name: /^main/ })).toBeVisible();
  });

  const control = (branch: string) =>
    dialog.getByRole("button", { name: "Start from " + branch });
  await test.step("the bar's branch, whose exact name the search lists on its second page, is the start branch", async () => {
    await expect(list.getByRole("option").first()).toHaveText(
      /^release\/2\s*This branch/,
    );
    await expect(control("release/2")).toBeVisible();
  });

  await test.step("Escape and a pick from the keyboard give the focus back to the branch control", async () => {
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(control("release/2")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(search).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(list).toHaveCount(0);
    await expect(control("main")).toBeFocused();
  });

  await test.step("Tab leaves the list closed, so Enter in the message field picks no row", async () => {
    await page.keyboard.press("Enter");
    await expect(search).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await expect(list).toHaveCount(0);
    await field.focus();
    await page.keyboard.type("Keep the start branch");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("Keep the start branch\n");
    await expect(control("main")).toBeVisible();
  });

  await test.step("Back from the dialog on the next branch leaves the dialog behind", async () => {
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(page).toHaveURL(/\/branches\?branch=octocat%2Flisbon-7k2q$/);
    await plus.click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/branches\?branch=release%2F2$/);
    // The + waits until the page has read what it needs, and an open dialog
    // keeps it from the accessibility tree.
    await expect(plus).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
});
