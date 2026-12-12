import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { repositoryRoot } from "../root";

import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { minutesAgo, reader } from "./new-branch-doubles";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * The sheet after a start on a phone: the viewer shows the new branch on the
 * screen that the reader was on, and opens the right panel's sheet on the
 * Agent tab once the new branch shows an entry, as
 * `viewer-chrome-new-branch.md` says. After a start onto a screen that the new
 * branch's catalogue lacks, or from the catalogue's home, the sheet opens once
 * the reader opens a screen. The suite's API runs no branch sandbox, so
 * `agent-routes.ts` answers the start and the new branch's reads.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/p3");

/**
 * Publish the fixture to `main`, open its publication on a phone with
 * `query`, and create a branch through the New branch dialog. `main` is a
 * branch that Mokly did not make; the start makes the branch that the double
 * then answers, whose first sandbox starts, and whose stage shows the screens
 * of `main` until then.
 */
async function createOnPhone(
  page: Page,
  label: string,
  query: string,
): Promise<AgentDouble> {
  const made = await publishedProject(page, label);
  const me = await reader(page);
  const branch = agentBranch({
    id: "made",
    projectId: made.projectId,
    name: "octocat/lisbon-7k2q",
    creator: me,
  });
  const session = agentSession({
    id: "made-session",
    projectId: made.projectId,
    agentBranchId: branch.id,
    branch: branch.name,
    starter: me,
  });
  const double: AgentDouble = {
    branch,
    sessions: [session],
    events: {},
    tokenUsable: true,
    pullRequest: { number: 5, state: "open", url: "https://github.com/x/5" },
    readerReports: 0,
    sent: [],
    start: {
      suggestion: branch.name,
      branches: [{ name: "main", default: true, committedAt: minutesAgo(60) }],
      searches: [],
      created: { branch, session },
      bodies: [],
    },
  };
  await routeAgent(page, made.projectId, double);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, made.publicationPath + query);
  await publishedViewerReady(page);

  const dialog = page.getByRole("dialog", { name: "New branch" });
  await page.getByRole("button", { name: "New branch" }).click();
  await dialog
    .getByRole("textbox", { name: "Message Claude" })
    .fill("Make the hero button primary");
  await dialog.getByRole("button", { name: "Create" }).click();
  return double;
}

/** The right panel's sheet is open, with the Agent tab current in it. */
async function expectAgentSheet(page: Page): Promise<void> {
  await expect(
    page.getByRole("tab", { name: "Agent", selected: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("tabpanel", { name: "Agent" })
      .getByText("Starting the sandbox"),
  ).toBeVisible();
}

/** Open the screen Start through the catalogue's sheet, as on a phone. */
async function openStart(page: Page): Promise<void> {
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Catalogue", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: /^Start( Changed)?$/ })
    .click();
}

test("on a phone a start shows the new branch on the reader's screen, with the right panel's sheet open on the Agent tab", async ({
  page,
}) => {
  const double = await createOnPhone(
    page,
    "start-sheet",
    "?catalogueScreen=start",
  );

  await expect(page).toHaveURL(
    /\/branches\?branch=octocat%2Flisbon-7k2q&catalogueScreen=start$/,
  );
  await expectAgentSheet(page);
  await expect(
    page.getByRole("status").filter({
      hasText: "Screens of main until the live screens start",
    }),
  ).toBeVisible();
  await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
    "octocat/lisbon-7k2q, Starting",
  );
  expect(double.start?.bodies).toHaveLength(1);
  await page.screenshot({
    path: resolve(screenshots, "start-sheet-phone.png"),
  });
});

test("on a phone a start onto a screen that the new branch lacks shows Item not found, and the screen that the reader opens next shows the right panel's sheet open on the Agent tab", async ({
  page,
}) => {
  // The fixture's catalogue, which `main` publishes, has no screen
  // `checkout`, so the new branch's stage cannot show the carried screen.
  await createOnPhone(page, "start-sheet-missing", "?catalogueScreen=checkout");

  await expect(page).toHaveURL(
    /\/branches\?branch=octocat%2Flisbon-7k2q&catalogueScreen=checkout$/,
  );
  await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
    "octocat/lisbon-7k2q, Starting",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: "Item not found" }),
  ).toBeVisible();

  await openStart(page);
  await expect(page).toHaveURL(
    /\/branches\?branch=octocat%2Flisbon-7k2q&catalogueScreen=start$/,
  );
  await expectAgentSheet(page);
});

test("on a phone a start from the catalogue's home shows the new branch's home, and the screen that the reader opens next shows the right panel's sheet open on the Agent tab", async ({
  page,
}) => {
  await createOnPhone(page, "start-sheet-home", "");

  await expect(page).toHaveURL(/\/branches\?branch=octocat%2Flisbon-7k2q$/);
  await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
    "octocat/lisbon-7k2q, Starting",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: "Mokly" }),
  ).toBeVisible();

  await openStart(page);
  await expect(page).toHaveURL(
    /\/branches\?branch=octocat%2Flisbon-7k2q&catalogueScreen=start$/,
  );
  await expectAgentSheet(page);
});
