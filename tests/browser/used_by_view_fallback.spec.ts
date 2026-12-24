/**
 * A Used by link names no view, so its screen opens in the reader's view.
 * The row links an instance that every viewport holds when one exists, and
 * an instance that only a hidden viewport holds shows that viewport.
 */

import { expect, type Page } from "@playwright/test";

import { browserSources } from "../../packages/viewer/tests/browser_sources.js";

import { test } from "./browser_test.js";
import { serveCatalogue } from "./catalogue_fixture.js";
import { usageRow } from "./panel_parts.js";
import {
  chooseViewport,
  NARROW_WINDOW,
  openUsage,
} from "./workspace_actions.js";

const SCREENS = `
export const wide = defineScreen({...metadata, path: "wide", title: "Wide", props: {}, variants: [],
 render: (props, context) => <main>{context.viewport === "desktop" ? <action.Component moklyInstance="wide" label="Wide only" /> : null}</main>});
export const mixed = defineScreen({...metadata, path: "mixed", title: "Mixed", props: {}, variants: [],
 render: (props, context) => <main>{context.viewport === "mobile" ? <action.Component moklyInstance="narrow" label="Narrow only" /> : null}<action.Component moklyInstance="everywhere" label="Everywhere" /></main>});
`;

let server: Awaited<ReturnType<typeof serveCatalogue>>;
test.beforeAll(async () => {
  server = await serveCatalogue({
    "specs/index.mockup.tsx": browserSources({
      body: '<action.Component label="Home action" />',
      extra: SCREENS,
    }),
  });
});
test.afterAll(async () => server?.close());

/** Press the Used by link of a consumer on the Action page. */
async function openUsedBy(page: Page, title: string): Promise<void> {
  const usage = await openUsage(page);
  await usageRow(usage, title).first().click();
  await expect(page).toHaveURL(
    /\/view\/[a-z]+\/\?(viewport=[a-z]+&)?instance=/u,
  );
}

const selection = (page: Page) =>
  page.locator('[data-inspect-section="selection"]');
const shownLabel = (page: Page) =>
  selection(page).getByLabel("label", { exact: true });
const selectedFrame = (page: Page) =>
  page.locator(".mbk-canvas-frame[data-selected] iframe");

test("a row links its instance that every viewport holds, in the reader's view", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/action/`);
  await chooseViewport(page, "mobile");
  await openUsedBy(page, "Mixed");
  await expect(shownLabel(page)).toHaveValue("Everywhere");
  await expect(selectedFrame(page)).toHaveAttribute(
    "data-workspace-frame",
    "mobile",
  );
});

test("on the canvas, an instance that only a hidden viewport holds shows that viewport", async ({
  page,
}) => {
  await page.goto(`${server.url}/view/action/`);
  await chooseViewport(page, "mobile");
  await openUsedBy(page, "Wide");
  await expect(shownLabel(page)).toHaveValue("Wide only");
  await expect(selectedFrame(page)).toHaveAttribute(
    "data-workspace-frame",
    "desktop",
  );
  // The canvas shows Both: the address names no viewport.
  await expect
    .poll(() => new URL(page.url()).searchParams.get("viewport"))
    .toBeNull();
});

test("below the layout breakpoint, an instance that only the other viewport holds picks its frame", async ({
  page,
}) => {
  await page.setViewportSize(NARROW_WINDOW);
  await page.goto(`${server.url}/view/action/`);
  await openUsedBy(page, "Wide");
  await expect(shownLabel(page)).toHaveValue("Wide only");
  await expect(page.getByRole("combobox", { name: "Frame" })).toHaveValue(
    "desktop-light",
  );
  // The address names the viewport that the frame picker picked.
  await expect
    .poll(() => new URL(page.url()).searchParams.get("viewport"))
    .toBe("desktop");
});
