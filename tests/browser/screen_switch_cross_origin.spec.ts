/**
 * The switch between two screens in an embedded viewer whose catalogue is on
 * another origin, with the `postMessage` adapter. A switch of a settled frame
 * keeps its `<iframe>` element and loads the new screen's page in it. The
 * adapter cannot check which document a load brought, so a frame takes a new
 * element when a second navigation can still run: at a route that the host
 * sets without the viewer's request, as at the host's Back and Forward, and
 * at a switch while the frame's page still loads.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { frameElement, hold, sameElement } from "./screen_switch_actions.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: '<h1>Home</h1><action.Component label="Visible" />',
    extra: ["Other", "Third"]
      .map(
        (title) =>
          `export const ${title.toLowerCase()} = defineScreen({...metadata, path: "${title.toLowerCase()}", title: "${title}", props: {}, render: () => <main><h1>${title}</h1><action.Component label="Visible" /></main>});`,
      )
      .join("\n"),
  });
});

test.afterAll(async () => fixture?.close());

const FRAME =
  '#one [data-mokly-stage] iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="light"]';

/**
 * Open the viewer on the home screen's Desktop frames. A `controlled` viewer
 * has a host that keeps the selection in its own history: it adds an entry
 * for each selection that the viewer asks for, and sets the selection of the
 * entry at Back and Forward.
 */
async function openViewer(page: Page, controlled = false) {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate((controlled) => {
    window.viewerHarness.start("one", {
      controlled,
      cross: true,
      defaultSelection: { screenPath: "home", viewport: "desktop" },
    });
    if (!controlled) return;
    const host = window.viewerHarness.get("one");
    const selection = () => host.props.selection!;
    window.history.replaceState({ screenPath: "home" }, "");
    host.props.onSelectionChange = (next) => {
      window.history.pushState({ screenPath: next.screenPath }, "");
      host.setSelection(next);
    };
    window.addEventListener("popstate", (event) =>
      host.setSelection({
        ...selection(),
        screenPath: (event.state as { screenPath: string }).screenPath,
      }),
    );
    host.render();
  }, controlled);
}

/** Open the screen at `path` from the viewer's catalogue. */
const openFromCatalogue = (page: Page, path: string) =>
  page.locator(`#one a[data-entry-id="${path}"]`).first().click();

/** Select the screen at `screenPath` through the viewer's public handle. */
function select(page: Page, screenPath: string) {
  return page.evaluate(
    (screenPath) =>
      window.viewerHarness.get("one").ref.current.select({ screenPath }),
    screenPath,
  );
}

test("a switch between two screens keeps each cross-origin frame's element and loads the new page in it", async ({
  page,
}) => {
  await openViewer(page);
  const frame = page.locator(FRAME);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const heading = frame.contentFrame().locator("h1");
  await expect(heading).toHaveText("Home");
  const element = await frameElement(frame);

  await select(page, "other");
  await expect(heading).toHaveText("Other");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, element)).toBe(true);

  await select(page, "home");
  await expect(heading).toHaveText("Home");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, element)).toBe(true);
});

test("at the host's Back and Forward, each cross-origin frame takes a new element and ends on the entry's page", async ({
  page,
}) => {
  await openViewer(page, true);
  const frame = page.locator(FRAME);
  const heading = frame.contentFrame().locator("h1");
  await expect(heading).toHaveText("Home");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const home = await frameElement(frame);

  // A switch that the viewer asks for, of a settled frame, keeps the element.
  await openFromCatalogue(page, "other");
  await expect(heading).toHaveText("Other");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, home)).toBe(true);

  await page.goBack();
  await expect(heading).toHaveText("Home");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, home)).toBe(false);
  const back = await frameElement(frame);

  await page.goForward();
  await expect(heading).toHaveText("Other");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, back)).toBe(false);
});

test("a quick switch past a cross-origin page that still loads ends on the last screen in a new element", async ({
  page,
}) => {
  await openViewer(page);
  const frame = page.locator(FRAME);
  const heading = frame.contentFrame().locator("h1");
  await expect(heading).toHaveText("Home");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  const home = await frameElement(frame);
  const held = await hold(
    page,
    /\/static\/mokly-generated\/other\/index\.desktop\.html/u,
  );

  await select(page, "other");
  await expect.poll(() => held.length).toBe(1);
  expect(await sameElement(frame, home)).toBe(true);
  await select(page, "third");
  await held[0]!.continue();
  await expect(heading).toHaveText("Third");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, home)).toBe(false);
});
