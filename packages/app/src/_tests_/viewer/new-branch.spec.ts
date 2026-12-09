import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import type { Session } from "../../api/types";
import { projectName } from "../../screens/account/project-name";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { installedRepository } from "../database-fixture";
import { expect, open, test } from "../harness";
import { apiOrigin } from "../origins";
import { repositoryRoot } from "../root";

import { routeAgent } from "./agent-routes";
import type { AgentDouble, StartDouble } from "./agent-routes";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * New branch's + joined to the publication pill, and the New branch dialog
 * that it opens. The suite's API runs no branch sandbox, so `agent-routes.ts`
 * answers the agent routes, the proposed name, the start branches and the
 * start, and patches the reads that let the reader start a branch.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/b3");

/** A time this many minutes before the test runs, as a commit date. */
function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** The reader's account, whose ID the start's session names as its starter. */
async function reader(page: Page): Promise<{ id: string; name: string }> {
  const answer = await page.request.get(apiOrigin + "/v1/session");
  const session = (await answer.json()) as Session;
  return { id: session.user.id, name: session.user.name };
}

/** The agent routes of a reader on `main`, whose agent branch runs live. */
async function startingDouble(page: Page, projectId: string) {
  const me = await reader(page);
  const branch = agentBranch({
    id: "agent-branch",
    projectId,
    name: "main",
    onGitHub: true,
    sandbox: { state: "running", step: null, link: { id: "l", online: true } },
  });
  const made = agentBranch({
    id: "made",
    projectId,
    name: "octocat/lisbon-7k2q",
    startBranch: "feature/cards",
    creator: me,
  });
  const start: StartDouble = {
    suggestion: "octocat/lisbon-7k2q",
    branches: [
      { name: "main", default: true, committedAt: minutesAgo(3 * 24 * 60) },
      { name: "feature/cards", default: false, committedAt: minutesAgo(40) },
      { name: "alex/copy", default: false, committedAt: minutesAgo(125) },
    ],
    searches: [],
    created: {
      branch: made,
      session: agentSession({
        id: "made-session",
        projectId,
        agentBranchId: made.id,
        branch: made.name,
        starter: me,
      }),
    },
    bodies: [],
  };
  // The pill finds the shown branch's agent branch through its sessions.
  const double: AgentDouble = {
    branch,
    sessions: [
      agentSession({
        id: "live-session",
        projectId,
        agentBranchId: branch.id,
        branch: branch.name,
        starter: me,
      }),
    ],
    events: {},
    tokenUsable: true,
    pullRequest: { number: 5, state: "open", url: "https://github.com/x/5" },
    readerReports: 0,
    sent: [],
    start,
  };
  await routeAgent(page, projectId, double);
  return { double, start };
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

  await test.step("on an agent branch the pill says Live, and the + stands beside it", async () => {
    await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
      "main, Live",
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

  await test.step("Create starts the branch with the proposed name and shows the new branch", async () => {
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/branches\?branch=octocat%2Flisbon-7k2q$/);
    expect(start.bodies.at(-1)).toEqual({
      startBranch: "feature/cards",
      message: "Give the cards one height",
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
