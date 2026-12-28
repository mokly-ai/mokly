/**
 * The switch between two screens in an embedded viewer whose catalogue is on
 * another origin, with the `postMessage` adapter. Each frame loads the new
 * screen's page in a new `<iframe>` element behind the old page's element,
 * which stays as a picture until the new page paints. This holds for a
 * switch that the viewer asks for, at the host's Back and Forward, and at a
 * quick switch past a page that still loads. While the new page's
 * stylesheet or document waits, the frame paints the old page, and the new
 * page then shows with no blank picture between.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { hold, runClock } from "./page_clock.js";
import {
  expectPaintedSwitch,
  frameElement,
  PICTURES,
  sameElement,
  type PaintedSwitch,
} from "./screen_switch_actions.js";
import { NARROW_WINDOW } from "./workspace_actions.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

/** A page with a large heading and a link to Other, which links its styles. */
const screen = (title: string) =>
  `<main><h1>${title}</h1><action.Component label="Visible" /><MockLink to="other">Open Other</MockLink></main>`;

test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: screen("Home"),
    extra: ["Other", "Third"]
      .map(
        (title) =>
          `export const ${title.toLowerCase()} = defineScreen({...metadata, path: "${title.toLowerCase()}", title: "${title}", props: {}, render: () => ${screen(title)}});`,
      )
      .join("\n"),
    screenVariants: '[{slug: "empty", title: "Empty", props: {}}]',
    styles: "h1 { color: rgb(20, 20, 20); font-size: 96px; }",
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

test("a switch between two screens loads each cross-origin page in a new element behind the old page's picture", async ({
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
  await expect(page.locator(PICTURES)).toHaveCount(0);
  expect(await sameElement(frame, element)).toBe(false);
  expect(await element.evaluate((old) => old.isConnected)).toBe(false);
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

  await openFromCatalogue(page, "other");
  await expect(heading).toHaveText("Other");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, home)).toBe(false);
  const other = await frameElement(frame);

  await page.goBack();
  await expect(heading).toHaveText("Home");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, other)).toBe(false);
  const back = await frameElement(frame);

  await page.goForward();
  await expect(heading).toHaveText("Other");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, back)).toBe(false);
});

test("a quick switch past a cross-origin page that still loads keeps the old page's picture and ends on the last screen", async ({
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
  await select(page, "third");
  const picture = page.locator(`${PICTURES}`).first();
  expect(
    await picture.evaluate((element, home) => element === home, home),
  ).toBe(true);
  await held[0]!.continue();
  await expect(heading).toHaveText("Third");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
  expect(await home.evaluate((old) => old.isConnected)).toBe(false);
});

/** The read of the new page of `path` that a test holds. */
const heldRead = (held: "stylesheet" | "document", path: string) =>
  held === "stylesheet"
    ? "**/styles/specs/index.mockup.tsx.css"
    : new RegExp(`/static/mokly-generated/${path}/index\\.desktop\\.html`, "u");

const CASES: Record<
  string,
  (page: Page, held: "stylesheet" | "document") => Promise<PaintedSwitch>
> = {
  "a first visit": async (page, held) => ({
    act: () => openFromCatalogue(page, "other"),
    held: heldRead(held, "other"),
    heading: "Other",
  }),
  "a second visit": async (page, held) => {
    await openFromCatalogue(page, "other");
    await settled(page, "Other");
    return {
      act: () => openFromCatalogue(page, "home"),
      held: heldRead(held, "home"),
      heading: "Home",
    };
  },
  "a link in a frame": async (page, held) => ({
    act: () =>
      page.locator(FRAME).contentFrame().getByText("Open Other").click(),
    held: heldRead(held, "other"),
    heading: "Other",
  }),
  "a variant": async (page, held) => ({
    act: () => select(page, "home/empty"),
    held: heldRead(held, "home/empty"),
    heading: "Home",
  }),
};

/** Wait until the frame shows the page of `heading` with no picture. */
async function settled(page: Page, heading: string) {
  const frame = page.locator(FRAME);
  await expect(frame.contentFrame().locator("h1")).toHaveText(heading);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
}

for (const held of ["stylesheet", "document"] as const) {
  for (const [name, setUp] of Object.entries(CASES))
    test(`${name}: while the new cross-origin page's ${held} waits, the frame paints the old page, and then the new page with no blank picture`, async ({
      page,
    }) => {
      await runClock(page);
      await openViewer(page);
      await settled(page, "Home");
      await expectPaintedSwitch(
        page,
        page.locator(FRAME),
        await setUp(page, held),
      );
    });

  for (const direction of ["Back", "Forward"] as const)
    test(`${direction}: while the new cross-origin page's ${held} waits, the frame paints the old page, and then the new page with no blank picture`, async ({
      page,
    }) => {
      await runClock(page);
      await openViewer(page, true);
      await settled(page, "Home");
      await openFromCatalogue(page, "other");
      await settled(page, "Other");
      if (direction === "Forward") {
        await page.goBack();
        await settled(page, "Home");
      }
      await expectPaintedSwitch(page, page.locator(FRAME), {
        act: () => (direction === "Back" ? page.goBack() : page.goForward()),
        held: heldRead(held, direction === "Back" ? "home" : "other"),
        heading: direction === "Back" ? "Home" : "Other",
      });
    });

  test(`the compact layout: while the new cross-origin page's ${held} waits, the picked frame paints the old page, and then the new page with no blank picture`, async ({
    page,
  }) => {
    await page.setViewportSize(NARROW_WINDOW);
    await runClock(page);
    await openViewer(page);
    await settled(page, "Home");
    await expectPaintedSwitch(page, page.locator(FRAME), {
      act: () => select(page, "other"),
      held: heldRead(held, "other"),
      heading: "Other",
    });
  });
}
