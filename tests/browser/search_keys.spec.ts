/**
 * The search keys under the shell design contract: ⌘K and Ctrl+K open the
 * catalogue's search and move focus to its field from anywhere in the shell,
 * and / does the same while focus is not in a text field. A standalone shell
 * hears them on its whole document, and an embedded root only inside the
 * root, so that the host page keeps its own keys. A canvas frame's document
 * forwards the keys to the shell. In the compact layout the keys also open
 * the catalogue's sheet, which holds the search.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { searchField, searchToggle } from "./catalogue_search.js";
import type {} from "./viewer_harness.js";
import { canvasFrame } from "./workspace_actions.js";

/** The focus glow's ring: a 4px spread without blur, before any other shadow. */
const GLOW = /^(?:rgba?|color)\([^)]*\) 0px 0px 0px 4px(?:,|$)/u;

async function shadow(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).boxShadow);
}

test("⌘K, Ctrl+K and / open the search from a catalogue row on its field, which glows, and / in the field types itself", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  const search = searchField(page);
  // The field around the input draws the glow; it has no role of its own.
  const field = page.locator(".mbk-search").filter({ has: search });
  const row = page
    .getByRole("navigation", { name: "Catalogue" })
    .getByRole("link", { name: "Getting started", exact: true });
  await expect(row).toBeVisible();
  for (const key of ["Control+K", "Meta+K", "/"]) {
    await expect(search, key).toBeHidden();
    await row.focus();
    await expect(row).toBeFocused();
    await page.keyboard.press(key);
    await expect(search, key).toBeFocused();
    // The key moves focus and types nothing into the field.
    await expect(search, key).toHaveValue("");
    await expect.poll(() => shadow(field), key).toMatch(GLOW);
    // An open search takes the focus back from a row.
    await row.focus();
    await expect.poll(() => shadow(field), key).not.toMatch(GLOW);
    await page.keyboard.press(key);
    await expect(search, key).toBeFocused();
    await page.keyboard.press("Escape");
  }
  await searchToggle(page).click();
  // In the field, / is the field's own key.
  await page.keyboard.press("/");
  await expect(search).toHaveValue("/");
});

test.describe("an embedded root", () => {
  let fixture: Awaited<ReturnType<typeof viewerFixture>>;

  test.beforeAll(async () => {
    fixture = await viewerFixture();
  });

  test.afterAll(async () => {
    await fixture?.close();
  });

  /** Start the root; `cross` mounts its frames from another origin. */
  async function startRoot(
    page: Page,
    width: number,
    cross = false,
  ): Promise<Locator> {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    await page.evaluate(
      (cross) => window.viewerHarness.start("one", { cross, responsive: true }),
      cross,
    );
    await page.waitForFunction(() =>
      Boolean(window.viewerHarness.get("one").ref.current),
    );
    return page.locator("#one");
  }

  test("Ctrl+K and / inside the root open its search, and the host page keeps its keys", async ({
    page,
  }) => {
    const root = await startRoot(page, 1440);
    // A control of the host page itself, outside the viewer root.
    await page.evaluate(() => {
      const button = document.createElement("button");
      button.textContent = "Host action";
      document.body.prepend(button);
    });
    const search = searchField(root);
    const row = root
      .getByRole("navigation", { name: "Catalogue" })
      .getByRole("link", { name: "Action", exact: true });
    for (const key of ["Control+K", "/"]) {
      await row.focus();
      await page.keyboard.press(key);
      await expect(search, key).toBeFocused();
    }
    const host = page.getByRole("button", { name: "Host action" });
    for (const key of ["Control+K", "/"]) {
      await host.focus();
      await page.keyboard.press(key);
      await expect(host, key).toBeFocused();
    }
  });

  test("the search keys pressed inside a cross-origin frame open the root's search", async ({
    page,
  }) => {
    const root = await startRoot(page, 1440, true);
    const search = searchField(root);
    const frame = root.locator(canvasFrame("mobile"));
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    for (const key of ["ControlOrMeta+K", "/"]) {
      // A click on an empty place of the frame's document gives it focus.
      await frame
        .contentFrame()
        .locator("html")
        .click({ position: { x: 4, y: 4 } });
      await expect(frame, key).toBeFocused();
      await page.keyboard.press(key);
      await expect(search, key).toBeFocused();
      // The frame kept the key, so it typed nothing into the field.
      await expect(search, key).toHaveValue("");
    }
  });

  for (const key of ["Control+K", "/"])
    test(`${key} opens the catalogue's sheet of a narrow root with its search focused`, async ({
      page,
    }) => {
      const root = await startRoot(page, 390);
      const catalogue = root.locator(".mbk-nav");
      const search = searchField(root);
      await expect(catalogue).toBeHidden();
      await root.getByRole("link", { name: "Mokly" }).focus();
      await page.keyboard.press(key);
      await expect(catalogue).toBeVisible();
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("");
      // Escape closes the search and leaves its sheet open.
      await page.keyboard.press("Escape");
      await expect(search).toBeHidden();
      await expect(searchToggle(root)).toBeFocused();
      await expect(catalogue).toBeVisible();
    });
});
