import { resolve } from "node:path";

import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { repositoryRoot } from "../root";

import {
  addedLine,
  description,
  homeDiff,
  subagentReply,
  subagentTurn,
} from "./agent-log-events";
import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { reader } from "./new-branch-doubles";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * The log of the reader's own session in the Agent tab, in the real viewer:
 * a subagent's read-only thread in its turn's work, and the diff that a
 * changed file's chip opens under the turn. The suite's API runs no branch
 * sandbox, so `agent-routes.ts` answers the agent branch, its session, its
 * events and the diff reads.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/p4/app");

test("the log shows a subagent's thread under the step that started it, and a file's chip opens its diff under the turn, closes it, and reads it again after a refusal", async ({
  page,
}) => {
  const made = await publishedProject(page, "agent-log");
  const me = await reader(page);
  const branch = agentBranch({
    id: "agent-branch",
    projectId: made.projectId,
    name: "main",
    onGitHub: true,
    sandbox: { state: "running", step: null, link: null },
  });
  const double: AgentDouble = {
    branch,
    sessions: [
      agentSession({
        id: "own",
        projectId: made.projectId,
        agentBranchId: branch.id,
        branch: "main",
        title: "Primary hero button",
        starter: me,
      }),
    ],
    events: { own: subagentTurn(me) },
    tokenUsable: true,
    pullRequest: { number: 5, state: "open", url: "https://github.com/x/5" },
    readerReports: 0,
    sent: [],
    diffs: [homeDiff],
    diffReads: [],
  };
  await routeAgent(page, made.projectId, double);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);
  // The right panel shows beside an open screen.
  await page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: /^Start/ })
    .click();
  await page.getByRole("tab", { name: "Agent" }).click();
  const log = page
    .getByRole("tabpanel", { name: "Agent" })
    .getByRole("region", { name: "Conversation" });

  await test.step("the subagent's thread stands folded in the turn's work, and opens to its steps and its reply", async () => {
    await log.getByText("3 tool calls", { exact: true }).click();
    const thread = log.getByText(description);
    await expect(thread).toBeVisible();
    await expect(log.getByText("2 tool calls")).toBeVisible();
    await expect(log.getByText(subagentReply)).toBeHidden();
    await thread.click();
    await expect(log.getByText("home · Dark")).toBeVisible();
    await expect(log.getByText(subagentReply)).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "subagent-thread-open.png"),
    });
  });

  const chip = (pressed: boolean) =>
    log.getByRole("button", { name: "home.tsx, 1 added, 1 removed", pressed });
  const diff = log.getByRole("region", { name: "src/screens/home.tsx" });
  await test.step("a press on a file's chip opens its diff under the turn, and a press on the pressed chip closes it", async () => {
    // The binary image changed no line, so its chip shows no counts.
    await expect(
      log.getByRole("button", { name: "hero.png", exact: true }),
    ).toBeVisible();
    await chip(false).click();
    await expect(diff.getByText(addedLine)).toBeVisible();
    await expect(chip(true)).toBeVisible();
    await page.screenshot({ path: resolve(screenshots, "diff-open.png") });
    await chip(true).click();
    await expect(diff).toHaveCount(0);
    await expect(chip(false)).toBeVisible();
  });

  await test.step("a refused read says that the diff couldn't load, and Try again reads it again", async () => {
    double.diffs?.push({ refusal: "agent-runner-unavailable" }, homeDiff);
    await chip(false).click();
    await expect(diff.getByRole("alert")).toContainText(
      "The diff couldn’t load",
    );
    await page.screenshot({ path: resolve(screenshots, "diff-refused.png") });
    await diff.getByRole("button", { name: "Try again" }).click();
    await expect(diff.getByText(addedLine)).toBeVisible();
    expect(double.diffReads).toEqual(["t1/0", "t1/0", "t1/0"]);
  });
});
