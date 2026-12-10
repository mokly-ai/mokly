import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import type { Session } from "../../api/types";
import { publicationPathFor } from "../addresses";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { apiOrigin } from "../origins";
import { publish } from "../publish";
import { repositoryRoot } from "../root";

import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { publishedProject, publishedViewerReady } from "./support";
import { row } from "./switcher-active-row";

/*
 * The agent branches of the branch selector and the credit line, in the real
 * viewer. The suite's API runs no branch sandbox, so `agent-routes.ts`
 * answers the project's agent branch, its session and its list, and patches
 * the reads that give the reader the Agent tab.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m62");

/** The reader's account, whose ID the session double names as the starter. */
async function reader(page: Page): Promise<{ id: string; name: string }> {
  const answer = await page.request.get(apiOrigin + "/v1/session");
  const session = (await answer.json()) as Session;
  return { id: session.user.id, name: session.user.name };
}

test("the switcher lists an agent branch among the branches with the state of its sandbox, its row leads from a saved publication to the branch with the Agent tab kept, and the reader's own session shows the credit line", async ({
  page,
}) => {
  const made = await publishedProject(page, "switcher-agent");
  const me = await reader(page);
  // A branch that is not on GitHub yet, so at first only the agent branch
  // list names it. Its sandbox is paused, so the stage shows a publication.
  const branch = agentBranch({
    projectId: made.projectId,
    name: "jo/lisbon-1234",
    startBranch: "main",
    creator: me,
    sandbox: { state: "paused", step: null, link: null },
  });
  const own = agentSession({
    id: "own",
    projectId: made.projectId,
    agentBranchId: branch.id,
    branch: branch.name,
    title: "Primary hero button",
    starter: me,
    credits: {
      kind: "spent",
      resetsAt: "2026-10-15T12:00:00Z",
      spentCents: 0,
      limitCents: 5000,
    },
  });
  const double: AgentDouble = {
    branch,
    sessions: [own],
    events: { own: [] },
    tokenUsable: true,
    pullRequest: {
      number: 5,
      state: "open",
      url: "https://github.com/octocat/Hello-World/pull/5",
    },
    readerReports: 0,
    sent: [],
  };
  await routeAgent(page, made.projectId, double);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, made.publicationPath);
  await publishedViewerReady(page);

  const pill = page.getByTestId("viewer-publication");
  const switcher = page.getByTestId("viewer-panel-switcher");
  const agentRow = row(switcher, /^jo\/lisbon-1234(?:\s|$)/);
  const agentTab = page.getByRole("tab", { name: "Agent" });
  const panel = page.getByRole("tabpanel", { name: "Agent" });
  /** Open the screen beside which the right panel shows. */
  const openScreen = () =>
    page
      .getByRole("navigation", { name: "Catalogue" })
      .getByRole("link", { name: /^Start/ })
      .click();

  await test.step("the Branches group lists the agent branch after the default branch, Paused, with no SHA", async () => {
    await pill.click();
    await expect(
      switcher.getByRole("group", { name: "Branches" }).getByRole("option"),
    ).toHaveText([/^main/, /^jo\/lisbon-1234/]);
    await expect(agentRow).toContainText("Paused");
    await expect(agentRow.locator(".mono-value")).toHaveCount(0);
    await page.screenshot({
      path: resolve(screenshots, "switcher-agent-branch.png"),
    });
    await page.keyboard.press("Escape");
    await expect(switcher).toHaveCount(0);
  });

  // A saved publication of the agent branch, which the branch list now names
  // too, and whose address is not the branch's own.
  const saved = await publish(made.token, made.projectId, {
    branch: branch.name,
  });
  await open(page, await publicationPathFor(page, made.projectId, saved.id));
  await publishedViewerReady(page);

  await test.step("the reader's own session shows the credit line of used-up credits over its composer", async () => {
    await openScreen();
    await agentTab.click();
    await expect(
      panel
        .getByRole("status")
        .filter({ hasText: "Mokly credits are used up until" }),
    ).toBeVisible();
    await expect(
      panel.getByRole("textbox", { name: "Message Claude" }),
    ).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "credit-line-used-up.png"),
    });
  });

  await test.step("on the saved publication, the agent branch's row is a link to the branch, not Current", async () => {
    await pill.click();
    await expect(agentRow).toHaveAttribute("href", /\S/);
    await expect(agentRow).not.toContainText("Current");
    await page.screenshot({
      path: resolve(screenshots, "switcher-saved-publication.png"),
    });
  });

  await test.step("its row opens the agent branch, whose pill says the same state, with the Agent tab still current", async () => {
    await agentRow.click();
    await expect(switcher).toHaveCount(0);
    // The pill also names the short SHA of the publication on the stage.
    await expect(pill).toHaveAccessibleName(
      /^jo\/lisbon-1234, Paused, [0-9a-f]{7}$/,
    );
    await openScreen();
    await expect(agentTab).toHaveAttribute("aria-selected", "true");
    await expect(
      panel.getByRole("textbox", { name: "Message Claude" }),
    ).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "agent-tab-kept.png"),
    });
  });
});
