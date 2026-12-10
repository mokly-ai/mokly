import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import type { Session } from "../../api/types";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { apiOrigin } from "../origins";
import { repositoryRoot } from "../root";

import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * The Agent tab of the viewer's right panel, on the branch of a publication.
 * The suite's API runs no branch sandbox, so `agent-routes.ts` answers the
 * agent branch, its sessions and its events, and patches the reads that give
 * the reader the tab. The reader's own session holds a finished turn in the
 * event kinds that the turns milestone adds.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/b2");
const startedAt = "2026-12-09T12:00:00Z";

/** The reader's account, whose ID the session double names as the starter. */
async function reader(page: Page): Promise<{ id: string; name: string }> {
  const answer = await page.request.get(apiOrigin + "/v1/session");
  const session = (await answer.json()) as Session;
  return { id: session.user.id, name: session.user.name };
}

function finishedTurn(starter: { id: string; name: string }) {
  const turn = { turnId: "t1", thread: null };
  return [
    {
      kind: "message",
      sequence: 1,
      createdAt: startedAt,
      actor: starter,
      messageId: "m1",
      body: "Make the hero button primary",
    },
    {
      kind: "turn",
      sequence: 2,
      createdAt: startedAt,
      turnId: "t1",
      model: "opus",
      effort: "high",
      messageIds: ["m1"],
    },
    {
      kind: "tool",
      sequence: 3,
      createdAt: startedAt,
      ...turn,
      tool: {
        id: "a",
        name: "Read",
        kind: "read",
        target: "src/home.tsx",
        state: "done",
      },
    },
    {
      kind: "tool",
      sequence: 4,
      createdAt: startedAt,
      ...turn,
      tool: {
        id: "b",
        name: "Edit",
        kind: "edit",
        target: "src/home.tsx",
        state: "done",
      },
    },
    {
      kind: "reply",
      sequence: 5,
      createdAt: startedAt,
      ...turn,
      messageId: "r1",
      text: "Done. The `Get started` button is primary.",
      answers: ["m1"],
    },
    {
      kind: "turn-end",
      sequence: 6,
      createdAt: startedAt,
      ...turn,
      state: "finished",
      cause: null,
      durationMs: 108_000,
      files: [
        {
          path: "src/home.tsx",
          previousPath: null,
          change: "modified",
          added: 1,
          removed: 1,
        },
      ],
      omittedFileCount: 0,
      filesUnavailable: false,
      error: null,
      endReason: null,
    },
  ];
}

test("the Agent tab shows the branch's sessions, opens the pull request and answers a send at the limit, on desktop and on a phone", async ({
  page,
}) => {
  const made = await publishedProject(page, "agent-tab");
  const me = await reader(page);
  const alex = { id: "alex", name: "Alex" };
  const branch = agentBranch({
    id: "agent-branch",
    projectId: made.projectId,
    name: "main",
    startBranch: "release/2026-autumn-campaign-with-a-long-name",
    onGitHub: true,
    sandbox: { state: "running", step: null, link: null },
  });
  const own = agentSession({
    id: "own",
    projectId: made.projectId,
    agentBranchId: branch.id,
    branch: "main",
    title: "Primary hero button",
    starter: me,
    createdAt: startedAt,
  });
  const theirs = agentSession({
    id: "theirs",
    projectId: made.projectId,
    agentBranchId: branch.id,
    branch: "main",
    title: "Dark mode check",
    starter: alex,
    createdAt: "2026-12-09T13:00:00Z",
  });
  const double: AgentDouble = {
    branch,
    sessions: [theirs, own],
    events: { own: finishedTurn(me), theirs: [] },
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
  // The right panel shows beside an open screen.
  await page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: /^Start/ })
    .click();

  const panel = page.getByRole("tabpanel", { name: "Agent" });
  await test.step("the strip lists the Agent tab, whose panel is 440px wide", async () => {
    await page.getByRole("tab", { name: "Agent" }).click();
    await expect(
      panel.getByRole("navigation", { name: "Sessions" }),
    ).toBeVisible();
    await expect
      .poll(async () => (await panel.boundingBox())?.width)
      .toBeGreaterThanOrEqual(439);
    await expect.poll(() => double.readerReports).toBeGreaterThan(0);
  });

  await test.step("the newest session shows, and another member's session names its starter", async () => {
    await expect(panel.getByText("Alex runs this session.")).toBeVisible();
    await expect(
      panel.getByRole("textbox", { name: "Message Claude" }),
    ).toHaveCount(0);
    await panel.getByRole("button", { name: "Primary hero button" }).click();
  });

  const log = panel.getByRole("region", { name: "Conversation" });
  await test.step("the reader's own session shows its turn and its composer", async () => {
    await expect(log.getByText("Make the hero button primary")).toBeVisible();
    await expect(log.getByText("2 tool calls")).toBeVisible();
    await expect(log.getByText("1m 48s")).toBeVisible();
    await expect(
      log.getByRole("button", { name: "home.tsx, 1 added, 1 removed" }),
    ).toBeVisible();
    await expect(
      panel.getByText("release/2026-autumn-campaign-with-a-long-name"),
    ).toBeVisible();
  });

  await test.step("Open pull request links the pull request it answered", async () => {
    await panel.getByRole("button", { name: "Open pull request" }).click();
    await expect(
      panel.getByRole("link", { name: "Pull request #5" }),
    ).toBeVisible();
  });

  const field = panel.getByRole("textbox", { name: "Message Claude" });
  await test.step("a message joins the log", async () => {
    await field.fill("Make it wider");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(log.getByText("Make it wider")).toBeVisible();
    await expect(field).toHaveValue("");
    expect(double.sent).toEqual(["Make it wider"]);
  });

  await test.step("a send at the workspace's limit keeps the message and names the running branches", async () => {
    double.refuseSend = {
      reason: "agent-sandbox-limit",
      data: {
        branches: [
          {
            branch: {
              ...branch,
              id: "busy",
              name: "alex/porto-3fd1",
              startBranch: "main",
            },
            session: theirs,
          },
        ],
      },
    };
    await field.fill("Give the cards one height");
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByRole("alert")).toHaveText(
      "Two branches are running turns in this workspace. Try again when a turn ends.",
    );
    await expect(
      panel.getByRole("list", { name: "Branches running turns" }),
    ).toContainText("alex/porto-3fd1");
    await expect(
      panel.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
    await expect(field).toHaveValue("Give the cards one height");
    await page.screenshot({
      path: resolve(screenshots, "agent-tab-desktop.png"),
    });
  });

  await test.step("on a phone the tab opens in the right panel's sheet", async () => {
    // The Agent tab stays current, and while the sheet is closed the dock
    // names it. The sheet opens on it, expanded around the refusal.
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("group", { name: "Canvas controls" })
      .getByRole("button", { name: "Agent" })
      .click();
    await expect(
      panel.getByRole("navigation", { name: "Sessions" }),
    ).toBeVisible();
    await expect(field).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "agent-tab-phone.png"),
    });
  });

  await test.step("with every tab hidden, the lone draft draws no ×, and + moves the focus to its field", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const row = panel.getByRole("navigation", { name: "Sessions" });
    await row
      .getByRole("button", { name: "Close Primary hero button" })
      .click();
    await row.getByRole("button", { name: "Close Dark mode check" }).click();
    await expect(
      row.getByRole("button", { name: "Untitled", exact: true }),
    ).toBeVisible();
    await expect(row.getByRole("button", { name: /^Close / })).toHaveCount(0);
    await row.getByRole("button", { name: "New session" }).click();
    await expect(field).toBeFocused();
  });
});
