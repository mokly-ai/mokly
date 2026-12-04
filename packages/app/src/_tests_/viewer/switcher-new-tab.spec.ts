import assert from "node:assert/strict";

import type { Page } from "@playwright/test";

import { expect, open, test } from "../harness";
import { publish } from "../publish";

import { publishedProject } from "./support";
import { expectActiveRow, row, searchName } from "./switcher-active-row";

test("Control+Enter opens a linked row in a new tab and reserved keys keep the switcher open", async ({
  page,
}) => {
  const context = page.context();
  const tabs: Page[] = [];
  context.on("page", (tab) => tabs.push(tab));
  const made = await publishedProject(page, "switcher-modified-enter");
  // A failed publication has a direct address and opens without loading a catalogue.
  await publish(made.token, made.projectId, {
    branch: "broken",
    corrupt: true,
  });
  await open(page, `${made.publicationPath}?panel=switcher`);
  const panel = page.getByTestId("viewer-panel-switcher");
  const search = panel.getByRole("combobox", { name: searchName, exact: true });
  const active = (name: string) =>
    expectActiveRow(panel, search, name, ["main", "broken"]);

  await expect(row(panel, "main")).toContainText("Current");
  await active("main");
  const here = page.url();
  await page.keyboard.press("Control+Enter");
  await expect(
    panel,
    "Control+Enter on Current keeps the switcher open",
  ).toBeVisible();
  await active("main");

  await page.keyboard.press("ArrowDown");
  await active("broken");
  for (const key of ["Shift+Enter", "Alt+Enter"]) {
    await page.keyboard.press(key);
    await expect(panel, `${key} keeps the switcher open`).toBeVisible();
    await active("broken");
  }

  const opened = context.waitForEvent("page");
  const left = page.waitForURL((url) => url.href !== here).then(() => null);
  const [tab] = await Promise.all([
    Promise.race([opened, left]),
    page.keyboard.press("Control+Enter"),
  ]);
  assert.ok(tab, "Control+Enter on a linked row opens a new tab");
  try {
    const link = row(panel, "broken").getByRole("link");
    const origin = new URL(here).origin;
    await expect
      .poll(async () => {
        const href = await link.getAttribute("href");
        return !!href && tab.url() === new URL(href, origin).href;
      }, "the new tab opens the link's address")
      .toBe(true);
    await expect(page).toHaveURL(here);
    await expect(panel).toBeVisible();
    await active("broken");
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toBe(tab);
  } finally {
    await tab.close();
  }
});
