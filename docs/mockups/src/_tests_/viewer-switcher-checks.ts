import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { agentCopy } from "../fixtures/agent-copy";
import { agentBranches } from "../fixtures/agent-session";
import {
  branches,
  buildingPullRequest,
  publication,
  pullRequests,
} from "../fixtures/publications";

const stripClass = ".fo-panel-keys";
const fullKeys = /^↑\s*↓\s*Move\s*↵\s*Open\s*esc\s*Close$/;
const closeKeys = /^esc\s*Close$/;

export function switcherSearch(page: Page): Locator {
  return page.getByRole("textbox", { name: "Find a branch or pull request" });
}

function referenceRows(page: Page): Locator {
  return page
    .getByRole("list", { name: /^(Branches|Pull requests)$/ })
    .getByRole("listitem");
}

function endStrip(page: Page): Locator {
  return page
    .locator(`.fo-viewer-panel-body ~ ${stripClass}:last-child`)
    .filter({ visible: true });
}

export async function expectSwitcherReferences(page: Page): Promise<void> {
  const rows = referenceRows(page);
  const branchRows = page
    .getByRole("list", { name: "Branches", exact: true })
    .getByRole("listitem");
  const references =
    branches.length + agentBranches.length + pullRequests.length;
  await expect(rows).toHaveCount(references);
  await expect(rows.first()).toContainText(branches[0].name);
  // The default branch comes first. The other names follow in bytewise order.
  // The project's agent branch stands among the other branches.
  await expect(branchRows).toHaveText([
    /^main/,
    /^alex\/bun-migration/,
    /^alex\/onboarding-copy/,
    /^alex\/token-rotation/,
    /^calummoore\/firna-controls/,
    /^calummoore\/lisbon-7k2q/,
    /^calummoore\/protocol-docs/,
    /^calummoore\/sydney-v1/,
  ]);
  await expect(
    page
      .getByRole("list", { name: "Pull requests", exact: true })
      .getByRole("listitem"),
  ).toHaveCount(pullRequests.length);
  for (const reference of branches)
    await expect(branchRows.filter({ hasText: reference.name })).toContainText(
      reference.detail,
    );

  await expect(rows.getByRole("link")).toHaveCount(references - 1);
  await expect(
    rows.filter({ hasText: "No publication yet" }).getByRole("link"),
  ).toHaveCount(1);
  await expect(
    rows.filter({ hasText: "Unable to publish" }).getByRole("link"),
  ).toHaveCount(3);
  await expect(rows.filter({ hasText: "Publishing now" })).toHaveCount(2);
  const current = rows.filter({ hasText: publication.branch });
  await expect(current).toContainText("Publishing now");
  await expect(current).toContainText("Current");
  await expect(current.getByRole("link")).toHaveCount(0);
  await expect(rows.filter({ hasText: "Current" })).toHaveCount(1);

  const opens = (text: string) =>
    rows
      .filter({ hasText: text })
      .getByRole("link")
      .getAttribute("data-mokly-link");
  expect(await opens(buildingPullRequest.title)).toBe(
    "product/viewer/pull-request/publishing",
  );
  expect(await opens("alex/token-rotation")).toBe(
    "product/viewer/standalone/publish",
  );
  expect(await opens("calummoore/protocol-docs")).toBe(
    "product/viewer/standalone/failed",
  );
  expect(await opens("alex/bun-migration")).toBe(
    "product/viewer/standalone/build/lockfile",
  );
  await expect(rows.filter({ hasText: "alex/onboarding-copy" })).toContainText(
    "Unable to publish",
  );
  expect(await opens("alex/onboarding-copy")).toBe("product/viewer/standalone");
  // An agent branch's row says what its sandbox gives the stage, as the pill
  // does, with a SHA only while it is paused, and opens its sessions.
  for (const agent of agentBranches) {
    const row = rows.filter({ hasText: agent.name });
    await expect(row).toContainText(agentCopy.states[agent.sandbox]);
    await expect(row.locator(".mono-value")).toHaveCount(
      "sha" in agent ? 1 : 0,
    );
    expect(await opens(agent.name)).toBe("product/viewer/standalone/agent");
  }
}

async function expectNoSearchRing(search: Locator): Promise<void> {
  await expect(search).toBeEnabled();
  await search.focus();
  await expect(search).toBeFocused();
  const frame = search.locator("..");
  await expect(frame).toHaveCSS("box-shadow", "none");
  await expect(frame).toHaveCSS("outline-style", "none");
  await expect(search).toHaveCSS("outline-style", "none");
}

async function expectNoRowOutlines(rows: Locator): Promise<void> {
  for (const row of await rows.all())
    await expect(row).toHaveCSS("outline-style", "none");
}

export async function expectPhoneSwitcher(page: Page): Promise<void> {
  await expect(page.locator(stripClass)).toHaveCount(0);
  await expectNoRowOutlines(referenceRows(page));
}

export async function expectSwitcherKeyboardCues(page: Page): Promise<void> {
  const rows = referenceRows(page);
  const current = page.getByText("Current", { exact: true });
  const active = rows.filter({ has: current });
  await expect(active).toBeVisible();
  await expect(active).toHaveCSS("outline-style", "solid");
  await expect(active).toHaveCSS("outline-width", "2px");
  await expect(active).toHaveCSS("outline-offset", "-2px");
  await expectNoRowOutlines(rows.filter({ hasNot: current }));
  await expect(endStrip(page)).toHaveText(fullKeys, { useInnerText: true });
  await expectNoSearchRing(switcherSearch(page));
}

export async function expectSwitcherWithoutRows(
  page: Page,
  searchable: boolean,
): Promise<void> {
  const search = switcherSearch(page);
  if (searchable) await expectNoSearchRing(search);
  else await expect(search).toBeDisabled();
  await expect(endStrip(page)).toHaveText(closeKeys, { useInnerText: true });
}
