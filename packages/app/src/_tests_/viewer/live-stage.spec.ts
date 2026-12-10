import { resolve } from "node:path";

import type { Page } from "@playwright/test";

import type { BuildStateV1 } from "@mokly/model";

import type { AgentBranch } from "../../data/agent-branches";
import { branchPathFor } from "../addresses";
import { agentBranch, agentSession } from "../data/agent-fixtures";
import { expect, open, test } from "../harness";
import { repositoryRoot } from "../root";

import { routeAgent } from "./agent-routes";
import type { AgentDouble } from "./agent-routes";
import { reader } from "./new-branch-doubles";
import { routeSessionHost } from "./session-host-double";
import { makePublic, publishedProject } from "./support";

/*
 * The stage of an agent branch in the real viewer: Live in the tag row while
 * the live screens follow the sandbox, Build failed in its place while
 * serve's newest rebuild failed, the live screens kept while the link of the
 * running sandbox is offline, and the start branch's screens dimmed under
 * their note while the sandbox starts. The suite's API runs no branch
 * sandbox, so `agent-routes.ts` answers the branch and the session host
 * double serves the published fixture as its live screens.
 */

const screenshots = resolve(repositoryRoot, ".context/agents-panel/m13/p3");
const failedShots = resolve(repositoryRoot, ".context/agents-panel/m13/p4/app");
const link = { id: "link", online: true, serve: "ready" } as const;

// The session host double fetches frames and assets while the viewer loads
// them, so a read still in flight when a test ends must not fail the run.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

/** The screen as the session host's frame of one viewport draws it. */
function liveScreenOf(
  page: Page,
  origin: string,
  viewport: "desktop" | "mobile",
) {
  return page
    .frameLocator(
      `iframe[src^="${origin}/static/mokly-generated/start/index.${viewport}.html"]`,
    )
    .getByRole("heading", { name: "Publish the draft" });
}

/** An agent branch of `main`'s published fixture, with the given sandbox. */
async function agentBranchOn(
  page: Page,
  label: string,
  sandbox: AgentBranch["sandbox"],
) {
  const made = await publishedProject(page, label);
  await makePublic(page, made.projectId);
  const me = await reader(page);
  const branch = agentBranch({
    id: "agent-branch",
    projectId: made.projectId,
    name: "jo/london-1234",
    creator: me,
    sandbox,
  });
  const double: AgentDouble = {
    branch,
    sessions: [
      agentSession({
        projectId: made.projectId,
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
  };
  await routeAgent(page, made.projectId, double);
  if (made.catalogueUrl === null) throw new Error("No catalogue published.");
  const host = await routeSessionHost(page, {
    projectId: made.projectId,
    branchId: branch.id,
    catalogueUrl: made.catalogueUrl,
  });
  const path = await branchPathFor(page, made.projectId, branch.name);
  return { double, host, address: path + "&catalogueScreen=start" };
}

test("the live screens show Live in the tag row, and stay while the link of the running sandbox is offline, without Live and with the pill saying Starting, on desktop and on a phone", async ({
  page,
}) => {
  const running = { state: "running", step: null, link } as const;
  const { double, host, address } = await agentBranchOn(
    page,
    "live-stage",
    running,
  );
  const setLink = (online: boolean) => {
    double.branch = {
      ...double.branch,
      sandbox: { ...running, link: { ...link, online } },
    };
    host.notice("connect-link", link.id);
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, address);
  const pill = page.getByTestId("viewer-publication");
  const tag = page.locator('[data-mokly-slot="statusEnd"]');
  const liveScreen = (viewport: "desktop" | "mobile") =>
    liveScreenOf(page, host.origin, viewport);

  await test.step("the live screens show, with Live after the change status", async () => {
    await expect(liveScreen("desktop")).toBeVisible();
    await expect(pill).toHaveAccessibleName("jo/london-1234, Live");
    await expect(tag).toHaveText("Live");
    await page.screenshot({
      path: resolve(screenshots, "live-tag-desktop.png"),
    });
  });

  await test.step("while the link is offline the live screens stay, Live goes, and the pill says Starting", async () => {
    setLink(false);
    await expect(pill).toHaveAccessibleName("jo/london-1234, Starting");
    await expect(tag).toHaveCount(0);
    await expect(liveScreen("desktop")).toBeVisible();
    await page.screenshot({
      path: resolve(screenshots, "offline-desktop.png"),
    });
  });

  await test.step("on a phone the entry bar names the screen without Live, and adds Live when the link is back", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(pill).toHaveAccessibleName("jo/london-1234, Starting");
    await expect(liveScreen("mobile")).toBeVisible();
    await expect(tag).toHaveCount(0);
    await page.screenshot({ path: resolve(screenshots, "offline-phone.png") });
    setLink(true);
    await expect(pill).toHaveAccessibleName("jo/london-1234, Live");
    await expect(tag).toHaveText("Live");
    await expect(liveScreen("mobile")).toBeVisible();
    await page.screenshot({ path: resolve(screenshots, "live-tag-phone.png") });
  });
});

/** Serve's state after its newest rebuild failed, with none waiting or running. */
const failedBuild: BuildStateV1 = {
  schemaVersion: 1,
  revision: 3,
  rebuild: { number: 2, state: "failed" },
  failedRebuild: {
    number: 2,
    diagnostics: [
      {
        code: "build-invalid",
        text: "[mokly/build-invalid] The entry has no title.",
      },
    ],
  },
  pendingViews: [],
  failedViews: [],
};

test("while serve's newest rebuild failed the tag row says Build failed in place of Live and the pill keeps Live, on desktop and on a phone", async ({
  page,
}) => {
  const { host, address } = await agentBranchOn(page, "live-stage-failed", {
    state: "running",
    step: null,
    link,
  });
  host.buildState(failedBuild);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, address);
  const pill = page.getByTestId("viewer-publication");
  const tag = page.locator('[data-mokly-slot="statusEnd"]');

  await test.step("the canvas section's head says Build failed after the change status", async () => {
    await expect(liveScreenOf(page, host.origin, "desktop")).toBeVisible();
    await expect(tag).toHaveText("Build failed");
    await expect(pill).toHaveAccessibleName("jo/london-1234, Live");
    await page.screenshot({
      path: resolve(failedShots, "build-failed-desktop.png"),
    });
  });

  await test.step("on a phone the entry bar says Build failed", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(liveScreenOf(page, host.origin, "mobile")).toBeVisible();
    await expect(tag).toHaveText("Build failed");
    await expect(pill).toHaveAccessibleName("jo/london-1234, Live");
    await page.screenshot({
      path: resolve(failedShots, "build-failed-phone.png"),
    });
  });
});

test("while the first sandbox starts the stage shows the start branch's screens dimmed under their note", async ({
  page,
}) => {
  const { address } = await agentBranchOn(page, "live-stage-start", {
    state: "starting",
    step: "installing",
    link: null,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, address);
  const note = page.getByRole("status").filter({
    hasText: "Screens of main until the live screens start",
  });
  await expect(note).toBeVisible();
  // The start branch's screen still shows beneath the note that dims it.
  await expect(
    page
      .frameLocator(
        'iframe[src*="/static/mokly-generated/start/index.desktop.html"]',
      )
      .getByRole("heading", { name: "Publish the draft" }),
  ).toBeVisible();
  await expect(page.getByTestId("viewer-publication")).toHaveAccessibleName(
    "jo/london-1234, Starting",
  );
  await expect(page.locator('[data-mokly-slot="statusEnd"]')).toHaveCount(0);
  await page.screenshot({ path: resolve(screenshots, "start-desktop.png") });
});
