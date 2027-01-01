import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { componentExplorer } from "./component_explorer_fixture.js";
import { untilLive } from "./frame_address.js";
import { expectMarkedLayer, layer, openLayer } from "./layers_actions.js";
import { usageRow } from "./panel_parts.js";
import {
  chooseViewport,
  openUsage,
  openPanelTab,
} from "./workspace_actions.js";

let server: Awaited<ReturnType<typeof componentExplorer>>;
test.beforeAll(async () => {
  server = await componentExplorer();
});
test.afterAll(async () => server?.close());
test("Used by links select a real screen instance and clear stale selection on navigation", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/action/`);
  const usage = await openUsage(page);
  await usageRow(usage, "Home").first().click();
  // The link names no view, so the destination keeps the reader's view.
  await expect(page).toHaveURL(/view\/home\/\?instance=[a-f0-9]{64}$/);
  // The row's link names the first of its instances in the catalogue's
  // order of instance keys: the footer Action. That instance is selected on
  // the Mobile frame of the preview scheme, and Inspect's Selection names its
  // component and its props.
  const selection = page.locator('[data-inspect-section="selection"]');
  await expect(selection).toContainText("Action");
  await expect(selection.getByLabel("label", { exact: true })).toHaveValue(
    "Finish",
  );
  await expect(
    page.locator(
      '.mbk-canvas-frame[data-selected] iframe[data-workspace-frame="mobile"]',
    ),
  ).toHaveCount(1);
  // The Layers tree marks the instance's row.
  await expectMarkedLayer(page, "Action · footer");
});

test("nested selection and frame Escape preserve focus and consumer markup", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/home/`);
  await chooseViewport(page, "desktop");
  const highlight = page.getByRole("switch", {
    name: "Highlight components",
    exact: true,
  });
  await expect(highlight).toBeEnabled();
  const frame = page.frameLocator('[data-workspace-frame="desktop"]');
  const html = await frame.locator("body").innerHTML();
  // The Action that the Home screen passes into the Pane's slot.
  await openPanelTab(page, "Inspect");
  await openLayer(page, "Pane · pane");
  await layer(page, "Action · slot").click();
  await expectMarkedLayer(page, "Action · slot");
  await expect(page.getByRole("img", { name: / selected, / })).toHaveCount(1);
  // Escape in the frame ends Highlight components and returns focus to the
  // switch, and the frame's markup stays the consumer's own. The switch
  // stands in the Browse tab.
  await openPanelTab(page, "Browse");
  await highlight.click();
  await expect(page.locator(".mbk-highlight-layer").first()).toBeVisible();
  await frame.getByRole("button", { name: "Inside", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
  await expect(highlight).toBeFocused();
  expect(await frame.locator("body").innerHTML()).toBe(html);
});

test("a generated MockLink opens a component variant entry", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/home/`);
  await page
    .frameLocator('[data-workspace-frame="mobile"]')
    .getByRole("link", { name: "Open Disabled Action", exact: true })
    .click();
  await expect(page).toHaveURL(/\/view\/action\/disabled\/$/);
  await expect(
    page.getByRole("heading", { name: "Action", exact: true }),
  ).toBeVisible();
  // The variant's page opens its parent's variant set; the Disabled row's
  // Light frame shows the saved variant.
  await expect(
    page
      .frameLocator(
        'iframe[data-workspace-variant="action/disabled"][data-workspace-color-scheme="light"]',
      )
      .getByRole("button", { name: "Continue" }),
  ).toBeDisabled();
});
test("a standalone frame miss keeps navigation available for a later route", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/home/`);
  await untilLive(page.locator('[data-workspace-frame="mobile"]'));
  const link = page
    .frameLocator('[data-workspace-frame="mobile"]')
    .getByRole("link", { name: "Open Disabled Action", exact: true });
  // A live page's runtime writes each link's marker again from its address
  // after a change, so the test changes the marker and presses the link in
  // one task, before that write.
  await link.evaluate((element: HTMLElement) => {
    element.setAttribute("data-mokly-link", "missing-entry");
    element.click();
  });
  await expect(page).toHaveURL(/\/view\/missing-entry\/$/);
  await expect(
    page.getByRole("heading", { name: "Item not found", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/view\/home\/$/);
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
});
