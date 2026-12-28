/**
 * Focus after Try again on the example Serve host, under the recovery focus
 * rule of the viewer protocol: the pressed button leaves, so focus moves to
 * the status that replaces it, and then to the content that replaces the
 * status. The routed stage has no status: its section shows while the
 * detail loads, so focus moves to its first frame. The routed detail fails
 * once, and the retried read waits until the test lets it through.
 */

import { expect, type Locator, type Page, type Route } from "@playwright/test";

import { readEntryDetail } from "@mokly/viewer";

import { test } from "./browser_test.js";
import { failThenHold, retry } from "./retry_focus.js";
import { networkFailure } from "./shell_error_allowances.js";
import { shownFrames } from "./shown_frames.js";
import { openUsage, openPropsTab } from "./workspace_actions.js";

const ENTRY = "example/components/action";
const DETAIL = detailAddress(ENTRY);
const SCREEN = "example/screens/welcome";
const DESCRIPTION = "A shared action with an optional destination and hint.";

/** The address of the detail file of `entry`. */
function detailAddress(entry: string): string {
  return `/mokly-viewer/entries/${entry}.json`;
}

/**
 * Open an entry with its first detail read failed and the next one held.
 * The entry's heading is found by its name: once the read fails, the stage's
 * failure heading comes before it.
 */
async function openFailed(
  page: Page,
  { entry, search = "", title } = { entry: ENTRY, title: "Action" },
): Promise<Route[]> {
  await page.setViewportSize({ width: 1280, height: 900 });
  const held = await failThenHold(page, detailAddress(entry), (route) =>
    route.abort(),
  );
  await page.goto(`/view/${entry}/${search}`);
  await expect(
    page
      .locator("#mb-main")
      .getByRole("heading", { level: 2, name: title, exact: true }),
  ).toBeVisible();
  return held;
}

test.beforeEach(({ allowBrowserError, baseURL }) => {
  // The aborted first read is the failure under test.
  allowBrowserError(networkFailure(baseURL!, DETAIL));
});

/**
 * Press Try again on the routed stage. The section shows at once, while the
 * retried read waits, so the first shown frame takes focus once its page
 * takes input, and keeps it when the detail arrives.
 */
async function retryStage(
  held: readonly Route[],
  stage: Locator,
  frame: Locator,
): Promise<void> {
  await stage.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => held.length).toBe(1);
  await expect(frame).toBeFocused();
  await held[0]!.continue();
  await expect(frame).toBeFocused();
}

test("Try again on the stage focuses its first frame while the detail loads", async ({
  page,
}) => {
  const held = await openFailed(page);
  const stage = page
    .getByRole("alert")
    .filter({ hasText: "This component could not be shown" });
  await expect(stage).toBeVisible();
  await retryStage(held, stage, shownFrames(page).first());
});

test("Try again on a screen whose first frame the Frames filter hides focuses the first shown frame", async ({
  allowBrowserError,
  baseURL,
  page,
}) => {
  allowBrowserError(networkFailure(baseURL!, detailAddress(SCREEN)));
  const held = await openFailed(page, {
    entry: SCREEN,
    search: "?viewport=mobile",
    title: "Welcome",
  });
  const stage = page
    .getByRole("alert")
    .filter({ hasText: "This screen could not be shown" });
  await retryStage(held, stage, page.getByTitle("Welcome — mobile — light"));
  await expect(page.getByTitle("Welcome — desktop — light")).toBeHidden();
});

test("Try again in Props focuses Loading props, then the panel heading", async ({
  page,
}) => {
  const held = await openFailed(page);
  // Props edits the row of the selected frame, so this chooses the
  // component's own row first.
  const props = await openPropsTab(page);
  await expect(props.getByRole("alert")).toHaveText(
    "Props couldn’t be loaded.",
  );
  await retry(held, props, props.getByRole("status"));
  await expect(
    props.getByRole("heading", { name: "Edit props", exact: true }),
  ).toBeFocused();
});

test("Try again in Used by focuses Loading usage, then the first section heading", async ({
  page,
}) => {
  const held = await openFailed(page);
  const usage = await openUsage(page);
  await expect(usage.getByRole("alert")).toHaveText(
    "Usage couldn’t be loaded.",
  );
  await retry(held, usage, usage.getByRole("status"));
  await expect(
    usage.getByRole("heading", { name: /^Used by \d+$/u }),
  ).toBeFocused();
});

test("Try again in Inspect's head focuses Loading description, then the description", async ({
  page,
}) => {
  const held = await openFailed(page);
  const head = page.getByRole("region", { name: "Details" });
  await expect(head.getByRole("alert")).toHaveText(
    "Description couldn’t be loaded.",
  );
  await retry(held, head, head.getByRole("status"));
  await expect(head.getByText(DESCRIPTION, { exact: true })).toBeFocused();
});

test("Try again in the head of an entry without a description focuses its title", async ({
  page,
}) => {
  const held = await openFailed(page);
  const head = page.getByRole("region", { name: "Details" });
  // The retried read answers with the family file without a description.
  await retry(held, head, head.getByRole("status"), async (route) => {
    const response = await route.fetch();
    const file = readEntryDetail(await response.json());
    for (const entry of file.entries) entry.details.description = "";
    await route.fulfill({ response, json: file });
  });
  await expect(
    head.getByRole("heading", { level: 2, name: "Action", exact: true }),
  ).toBeFocused();
});
