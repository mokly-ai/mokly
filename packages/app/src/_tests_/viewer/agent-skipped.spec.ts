import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import type { Session } from "../../api/types";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { apiOrigin } from "../origins";
import { repositoryRoot } from "../root";
import { claudeRow, connectModal, refuseLogin } from "../settings/agent-logins";
import { pressWrite } from "../writes";

import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { publishedProject, publishedViewerReady } from "./support";

/*
 * The line of a skipped login over the reader's composer, against the real
 * login routes. The suite's API runs no branch sandbox, so `agent-routes.ts`
 * answers the agent branch, its session and its events, and the test marks
 * the reader's login refused where the gateway's report would, as the
 * Agents pane's own spec does.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/p2");
const createdAt = "2026-12-10T09:00:00Z";
const loginRoute = "/v1/account/agent-logins/claude";

/** The reader's account, whose ID the session double names as the starter. */
async function reader(page: Page): Promise<{ id: string; name: string }> {
  const answer = await page.request.get(apiOrigin + "/v1/session");
  const session = (await answer.json()) as Session;
  return { id: session.user.id, name: session.user.name };
}

/** Connect the reader's own Claude subscription, as the Agents pane does. */
async function connectSubscription(page: Page): Promise<void> {
  await page.evaluate(
    async ([origin, route]) => {
      const session = await fetch(`${origin}/v1/session`, {
        credentials: "include",
      });
      const { csrfToken } = (await session.json()) as { csrfToken: string };
      const answer = await fetch(origin + route, {
        method: "PUT",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({ kind: "subscription", token: "first-token" }),
      });
      if (!answer.ok) throw new Error(`connect failed: ${answer.status}`);
    },
    [apiOrigin, loginRoute] as const,
  );
}

/** The reader's message and a turn of it that the runner's error ended. */
function failedTurn(starter: { id: string; name: string }, from: number) {
  return [
    {
      kind: "message",
      sequence: from,
      createdAt,
      actor: starter,
      messageId: "m" + from,
      body: "Make the cards one height",
    },
    {
      kind: "turn",
      sequence: from + 1,
      createdAt,
      turnId: "t" + from,
      model: "opus",
      effort: "high",
      messageIds: ["m" + from],
    },
    {
      kind: "turn-end",
      sequence: from + 2,
      createdAt,
      turnId: "t" + from,
      thread: null,
      state: "failed",
      cause: null,
      durationMs: 3_000,
      files: [],
      omittedFileCount: 0,
      filesUnavailable: true,
      error: { code: "model-refused", message: "The provider refused." },
      endReason: null,
    },
  ];
}

test("the line of a skipped login comes with the failed turn that marked the reader's login, stands over a draft's composer too, and goes once Replace replaced the login", async ({
  page,
}) => {
  const made = await publishedProject(page, "agent-skipped");
  const me = await reader(page);
  await connectSubscription(page);
  const branch = agentBranch({
    id: "agent-branch",
    projectId: made.projectId,
    name: "main",
    startBranch: "release/2",
    onGitHub: true,
    sandbox: { state: "running", step: null, link: null },
  });
  const own = agentSession({
    id: "own",
    projectId: made.projectId,
    agentBranchId: branch.id,
    branch: "main",
    title: "Card heights",
    starter: me,
    createdAt,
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
  // The right panel shows beside an open screen.
  await page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: /^Start/ })
    .click();
  await page.getByRole("tab", { name: "Agent" }).click();
  const panel = page.getByRole("tabpanel", { name: "Agent" });
  const field = panel.getByRole("textbox", { name: "Message Claude" });
  const line = panel.getByText("Your Claude login stopped working");
  await expect(field).toBeVisible();
  await expect(line).toHaveCount(0);

  await test.step("a failed turn that marked the reader's login brings the line, with Replace", async () => {
    refuseLogin({ userId: me.id });
    double.events.own?.push(...failedTurn(me, 1));
    await expect(
      panel.getByText("Claude couldn’t finish this turn"),
    ).toBeVisible();
    await expect(line).toBeVisible();
    await expect(panel.getByRole("button", { name: "Replace" })).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "skipped-line-session.png"),
    });
  });

  await test.step("the line stands over the composer of a draft tab too", async () => {
    await panel
      .getByRole("navigation", { name: "Sessions" })
      .getByRole("button", { name: "New session" })
      .click();
    await expect(panel.getByText("New session", { exact: true })).toBeVisible();
    await expect(field).toBeVisible();
    await expect(line).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "skipped-line-draft.png"),
    });
  });

  await test.step("Replace opens the reader's Agents pane, and the line goes once the pane that replaced the login closes", async () => {
    await panel.getByRole("button", { name: "Replace" }).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("settings") === "agents",
    );
    const row = claudeRow(page);
    await expect(row).toContainText("Stopped working");
    await row.getByRole("button", { name: "Replace Claude" }).click();
    const modal = connectModal(page);
    await modal
      .getByLabel("Subscription token", { exact: true })
      .fill("second-token");
    await pressWrite(
      page,
      modal.getByTestId("connect-agent-login"),
      "PUT",
      loginRoute,
    );
    await expect(modal).toHaveCount(0);
    await expect(row).not.toContainText("Stopped working");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .click();
    await expect(page).toHaveURL((url) => !url.searchParams.has("settings"));
    await expect(field).toBeVisible();
    await expect(line).toHaveCount(0);
  });
});
