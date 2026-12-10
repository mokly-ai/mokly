import { resolve } from "node:path";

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
 * Agent tab once the new branch shows its screens, as `viewer-chrome-agent.md`
 * ("New Branch") says. The suite's API runs no branch sandbox, so
 * `agent-routes.ts` answers the start and the new branch's reads.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/p3");

test("on a phone a start shows the new branch on the reader's screen, with the right panel's sheet open on the Agent tab", async ({
  page,
}) => {
  const made = await publishedProject(page, "start-sheet");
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
  // `main` is a branch that Mokly did not make; the start makes the branch
  // that the double then answers, whose first sandbox starts.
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
  await open(page, made.publicationPath + "?catalogueScreen=start");
  await publishedViewerReady(page);

  const dialog = page.getByRole("dialog", { name: "New branch" });
  await page.getByRole("button", { name: "New branch" }).click();
  await dialog
    .getByRole("textbox", { name: "Message Claude" })
    .fill("Make the hero button primary");
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page).toHaveURL(
    /\/branches\?branch=octocat%2Flisbon-7k2q&catalogueScreen=start$/,
  );
  const tab = page.getByRole("tabpanel", { name: "Agent" });
  await expect(tab.getByText("Starting the sandbox")).toBeVisible();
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
