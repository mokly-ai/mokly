/**
 * The host's `changesStart` slot in an embedded viewer over the copied
 * comparison output. The host's content shows in the Changes section, under
 * its heading and before the compare modes, and a link in it stays the host's:
 * the shell does not route it, so the browser follows it. A host component
 * that renders nothing leaves the section as it is without the slot.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { changesSlotHost, type ChangesSlotHost } from "./changes_slot_host.js";
import { comparisonPaths, test } from "./comparison_test.js";
import { openChanges } from "./panel_actions.js";
import { changesSection } from "./panel_parts.js";

let host: ChangesSlotHost;

test.beforeAll(async () => {
  host = await changesSlotHost();
});

test.afterAll(async () => {
  await host?.close();
});

/**
 * The address of a catalogue page, which the host's link names: the shell
 * routes in place a link of its own that names such a page.
 */
const HOST_LINK = `/view/${comparisonPaths.unchanged}/`;

/** Show the changed screen's Changes section with the host's `slot` content. */
async function openHostChanges(page: Page, slot?: "empty" | "link") {
  const query = new URLSearchParams({ entry: comparisonPaths.changed });
  if (slot) query.set("slot", slot);
  if (slot === "link") query.set("link", HOST_LINK);
  await page.goto(`${host.url}/viewer.html?${query}`);
  await openChanges(page);
  await expect(compareModes(page)).toBeVisible();
}

/** The compare modes of the Changes section. */
function compareModes(page: Page): Locator {
  return changesSection(page).getByRole("group", { name: "Comparison mode" });
}

/** The top and the bottom edge of an element, in page pixels. */
async function edges(
  locator: Locator,
): Promise<{ top: number; bottom: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element has no box");
  return { top: box.y, bottom: box.y + box.height };
}

test("the host's content shows under the heading and before the compare modes, and its link stays the host's", async ({
  page,
}) => {
  await openHostChanges(page, "link");
  const section = changesSection(page);
  const content = section.getByText(/^Host check passed\./u);
  await expect(content).toBeVisible();
  const heading = await edges(
    section.getByRole("heading", { name: "Changes", exact: true }),
  );
  const slot = await edges(content);
  const modes = await edges(compareModes(page));
  expect(heading.bottom).toBeLessThanOrEqual(slot.top);
  expect(slot.bottom).toBeLessThanOrEqual(modes.top);

  // The shell leaves the host's link alone, so the browser loads its page.
  await section.getByRole("link", { name: "Open the host page" }).click();
  await expect(page).toHaveURL(`${host.url}${HOST_LINK}`);
});

test("a host component that renders nothing takes no space above the compare modes", async ({
  page,
}) => {
  // A host that gives no slot draws no container; the modes then follow the
  // heading directly.
  await openHostChanges(page);
  const without = await edges(compareModes(page));
  await openHostChanges(page, "empty");
  expect((await edges(compareModes(page))).top).toBe(without.top);
});
