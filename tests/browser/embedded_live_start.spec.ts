/**
 * A live start over stored screens, under the live start rule of the
 * embedded viewer live contract: the first prop edit asks the host to start
 * a Serve, the stored frames stay and the canvas says "Updating preview…",
 * and the held edits render once the host gives the viewer the live screens
 * of the same catalogue. When the live screens stop, the stored screens come
 * back with the edits and Try again.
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

function setState(page: Page, state: string): Promise<void> {
  return page.evaluate((state) => {
    const host = window as unknown as { liveStart(state: string): void };
    host.liveStart(state);
  }, state);
}

const starts = (page: Page) =>
  page.evaluate(() => (window as unknown as { starts: number }).starts);

test("a prop edit on stored screens starts live screens once, waits on the stored frames, and renders on the live screens", async ({
  page,
}) => {
  const server = await serveLiveCatalogue();
  try {
    await page.goto(
      await routeSourceChangeHost(page, server.url, "live_start_entry.tsx"),
    );
    const props = await openPropsTab(page);
    const label = props.getByRole("textbox", { name: "label" });
    await expect(label).toBeEditable();
    await label.fill("Held edit");
    await expect.poll(() => starts(page)).toBe(1);
    const status = page.locator(".mbk-edit-status");
    await expect(status).toHaveText("Updating preview…");
    await expect(status).toBeInViewport();

    await setState(page, "starting");
    await label.fill("Held edit again");
    await expect(status).toHaveText("Updating preview…");
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Hello 1")]);
    expect(await starts(page)).toBe(1);

    await showSource(page, "live");
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Held edit again 1")]);
    await expect(status).toHaveText("");

    await setState(page, "failed");
    await showSource(page, "stored");
    await expect
      .poll(() => frameTexts(page))
      .toEqual([expect.stringContaining("Hello 1")]);
    await expect(props.getByRole("alert")).toContainText(
      "Editing could not start.",
    );
    await expect(label).toHaveValue("Held edit again");
    await expect(label).toBeDisabled();
    await props.getByRole("button", { name: "Try again" }).click();
    expect(await starts(page)).toBe(2);
  } finally {
    await closeServe(page, server);
  }
});
