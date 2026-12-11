import type { Locator, Page } from "@playwright/test";

import type { PresenceLocation } from "../../api/types";
import { liveProjectUrl } from "../../data/live-client";
import { expect, test } from "../harness";
import { apiOrigin } from "../origins";

import { member, openScreen } from "./presence-readers";
import { publishedProject } from "./support";

/** An untitled screen on another branch: a place of 43 characters with spaces. */
const spaced = "specs/account-settings · fix-login-redirect";
/** The longest path that presence carries, 256 characters with no break. */
const unbroken = "specs/" + "a".repeat(250);

/**
 * Give a member the place `location`. The pinned publication has no screen
 * whose words are this long, so no page of the app can show such a place: the
 * member's tab sends it on a socket of its own, as the app's tab sends its
 * place. The tab first opens the app server's health answer, a document on
 * the app's origin that runs no app code and so holds no presence, so that
 * socket is the member's only connection.
 */
async function sendPlace(
  tab: Page,
  projectId: string,
  location: PresenceLocation,
) {
  await tab.goto("/_health");
  const url = liveProjectUrl(apiOrigin, projectId).href;
  await tab.evaluate(
    ([address, place]) =>
      new Promise<void>((resolve, reject) => {
        const socket = new WebSocket(address);
        Object.assign(window, { presencePlace: socket });
        socket.addEventListener("open", () => {
          socket.send(JSON.stringify({ type: "location", location: place }));
          resolve();
        });
        socket.addEventListener("error", () =>
          reject(new Error("The live socket did not open")),
        );
      }),
    [url, location] as const,
  );
}

/** How far an element's content passes its box, across and down, in px. */
function overflow(element: Locator): Promise<number[]> {
  return element.evaluate((node) => [
    node.scrollWidth - node.clientWidth,
    node.scrollHeight - node.clientHeight,
  ]);
}

test("a long place moves below the name in People here and in a person's menu, so each name shows whole and nothing scrolls sideways", async ({
  page,
  browser,
}) => {
  const made = await publishedProject(page, "presence places");
  const maya = await member(page, browser, made.projectId, "Maya Chen");
  const sam = await member(page, browser, made.projectId, "Sam Ortiz");
  const place = (screenPath: string, branch: string): PresenceLocation => ({
    publication: made.publicationId,
    branch,
    pullRequest: null,
    screenPath,
    viewport: "both",
    colorScheme: "light",
  });
  await sendPlace(
    maya.tab,
    made.projectId,
    place("specs/account-settings", "fix-login-redirect"),
  );
  await sendPlace(sam.tab, made.projectId, place(unbroken, "main"));

  await page.setViewportSize({ width: 960, height: 900 });
  await openScreen(page, made.publicationPath, "start");
  await page.getByRole("button", { name: "2 people here" }).click();
  const list = page.getByRole("menu", { name: "People here" });
  for (const [name, where] of [
    ["Maya Chen", spaced],
    ["Sam Ortiz", unbroken],
  ] as const) {
    const row = list.getByRole("menuitem", { name: name + ", " + where });
    const shown = row.getByText(name, { exact: true });
    await expect.poll(() => overflow(shown), name).toEqual([0, 0]);
    await expect(row.getByTitle(where, { exact: true })).toBeVisible();
  }
  // The rows' body, which would scroll sideways under a place too wide.
  const body = list.locator("xpath=..");
  await expect.poll(async () => (await overflow(body))[0]).toBe(0);

  await list.getByRole("menuitem", { name: "Maya Chen, " + spaced }).click();
  const menu = page.getByRole("dialog", { name: "People here" });
  await expect(menu.getByRole("menu", { name: "Maya Chen" })).toBeVisible();
  const where = menu.getByText(spaced, { exact: true });
  await expect
    .poll(() => overflow(where), "her place shows whole")
    .toEqual([0, 0]);
  await maya.tab.context().close();
  await sam.tab.context().close();
});
