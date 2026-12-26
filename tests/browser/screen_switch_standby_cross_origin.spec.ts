/**
 * The standby in an embedded viewer whose catalogue is on another origin,
 * with the `postMessage` adapter. A pointer that rests on a link of the
 * viewer's tree loads that screen's page behind the live page. The click
 * then shows that element with no new read of the page and with no blank
 * picture between.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  frameElement,
  PICTURES,
  sameElement,
  watchPictures,
} from "./screen_switch_actions.js";
import {
  frameClip,
  inkIn,
  nextPaint,
  recordPaint,
} from "./screen_switch_pixels.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

/** A page with a large heading, which links its styles. */
const screen = (title: string) =>
  `<main><h1>${title}</h1><action.Component label="Visible" /></main>`;

test.beforeAll(async () => {
  fixture = await viewerFixture({
    body: screen("Home"),
    extra: `export const other = defineScreen({...metadata, path: "other", title: "Other", props: {}, render: () => ${screen("Other")}});`,
    styles: "h1 { color: rgb(20, 20, 20); font-size: 96px; }",
  });
});

test.afterAll(async () => fixture?.close());

const LIGHT_DESKTOP =
  'iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="light"]';
const FRAME = `#one [data-mokly-stage] ${LIGHT_DESKTOP}`;
const OTHER_PAGE = /\/static\/mokly-generated\/other\/index\.desktop\.html/u;

/** Open the viewer on the home screen's Desktop frames. */
async function openViewer(page: Page) {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(() =>
    window.viewerHarness.start("one", {
      cross: true,
      defaultSelection: { screenPath: "home", viewport: "desktop" },
    }),
  );
}

test("on another origin a pointer that rests on a link loads the page behind the live page, and the click shows that element with no new read and no blank picture", async ({
  page,
}) => {
  await openViewer(page);
  const frame = page.locator(FRAME);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(frame.contentFrame().locator("h1")).toHaveText("Home");
  const reads: string[] = [];
  page.on("request", (request) => {
    if (OTHER_PAGE.test(request.url())) reads.push(request.url());
  });
  const link = page.locator('#one a[data-entry-id="other"]').first();
  await link.hover();
  const standby = page
    .locator("#one [data-mokly-stage] figure")
    .filter({ has: page.locator(LIGHT_DESKTOP) })
    .locator(".mbk-frag-standby");
  await expect(standby.contentFrame().locator("h1")).toHaveText("Other");
  await nextPaint(page);
  await nextPaint(page);
  const element = await frameElement(standby);
  const count = reads.length;
  expect(count).toBeGreaterThan(0);

  const clip = await frameClip(frame);
  const pictured = await watchPictures(page);
  const pictures = await recordPaint(page, async () => {
    await link.click();
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    await expect(frame.contentFrame().locator("h1")).toHaveText("Other");
    await nextPaint(page);
  });
  expect(await sameElement(frame, element)).toBe(true);
  expect(reads.length).toBe(count);
  expect(await pictured()).toBe(false);
  await expect(page.locator(PICTURES)).toHaveCount(0);
  const ink = (await inkIn(page, pictures, clip)).filter(
    (value) => !Number.isNaN(value),
  );
  expect(ink.length).toBeGreaterThan(0);
  expect(ink.filter((value) => value < 40)).toEqual([]);
});
