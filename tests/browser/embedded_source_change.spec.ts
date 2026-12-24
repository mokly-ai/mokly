/**
 * One embedded viewer across a change of source, under the source change rule
 * of the viewer shell state contract: the host gives the viewer the stored
 * screens of a Serve catalogue and then its live screens again, and the
 * viewer keeps its shell, the Inspect panel's Props tab, the selected layer
 * and a prop edit. The stored screens show the saved props, and the edit
 * renders again on the live screens.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { closeServe, serveLiveCatalogue } from "./live_shell_fixture.js";
import { openPropsTab } from "./panel_actions.js";
import { routeSourceChangeHost, showSource } from "./source_change_host.js";

/** The text of each stage frame of the embedded shell. */
function frameTexts(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLIFrameElement>(
        "[data-mokly-shell] iframe[data-workspace-frame]",
      ),
    ].map((frame) => frame.contentDocument?.body?.innerText ?? ""),
  );
}

test("live screens that change to stored screens and back keep the shell, the Props tab, the selection and a prop edit", async ({
  page,
}) => {
  const server = await serveLiveCatalogue();
  try {
    await page.goto(await routeSourceChangeHost(page, server.url));
    const props = await openPropsTab(page);
    const label = props.getByRole("textbox", { name: "label" });
    await expect(label).toBeEditable();
    await label.fill("Kept edit");
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Kept edit 1")]);
    const shell = await page.locator("[data-mokly-shell]").elementHandle();
    const selected = page
      .getByRole("tree", { name: "Layers" })
      .locator('[role="treeitem"][aria-selected="true"]');
    await expect(selected).toHaveCount(1);
    const layer = await selected.textContent();

    await showSource(page, "stored");
    // The stored screens show the saved document, with no live render.
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Hello 1")]);
    const tab = page.getByRole("tab", { name: "Props", exact: true });
    await expect(tab).toHaveAttribute("aria-selected", "true");
    // Stored screens show the saved props; the store keeps the edit.
    await expect(
      props.getByRole("heading", { name: "Saved props" }),
    ).toBeVisible();
    await expect(selected).toHaveText(layer ?? "");

    await showSource(page, "live");
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Kept edit 1")]);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(label).toHaveValue("Kept edit");
    await expect(selected).toHaveText(layer ?? "");
    expect(
      await page
        .locator("[data-mokly-shell]")
        .evaluate((node, kept) => node === kept, shell),
    ).toBe(true);
  } finally {
    await closeServe(page, server);
  }
});
