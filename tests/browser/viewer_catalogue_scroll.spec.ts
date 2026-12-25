/**
 * The catalogue's scroll in an embedded viewer: it brings a row into view in
 * the catalogue only, so a host page that shows a part of the viewer stays
 * where its reader left it, and a newer entry wins over a folder reveal that
 * still waits for the host.
 */

import { expect, type Page } from "@playwright/test";

import type { ViewerSelection } from "@mokly/viewer";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { passRenderingUpdates } from "./page_settling.js";
import type {} from "./viewer_harness.js";

/** An entry near the start of the catalogue, and one far below it. */
const NEAR = "a/near";
const FAR = "z/far";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  // A folder starts closed, so each entry between the two has its own.
  const screens = [
    NEAR,
    FAR,
    ...Array.from({ length: 40 }, (_, index) => `m-${index}/entry`),
  ];
  fixture = await viewerFixture({
    extra: screens
      .map(
        (path, index) =>
          `export const row${index} = defineScreen({...metadata, path: "${path}", title: "Title of ${path}", props: {}, render: () => <main>Row</main>});`,
      )
      .join("\n"),
  });
});
test.afterAll(async () => {
  await fixture?.close();
});

/**
 * Mount a controlled viewer, 600px high, in a host page that has scrolled the
 * viewer's first `clipped` pixels away. The host commits a selection only on request.
 */
async function openClipped(
  page: Page,
  { width, clipped }: { width: number; clipped: number },
  selection: Partial<ViewerSelection>,
) {
  await page.setViewportSize({ width, height: 700 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate((defaultSelection) => {
    window.viewerHarness.start("one", {
      controlled: true,
      defaultSelection,
      responsive: true,
    });
    document.getElementById("one")!.style.height = "600px";
    document.body.style.paddingBottom = "2000px";
  }, selection);
  await expect(row(page)).toBeAttached();
  await page.evaluate((top) => window.scrollTo(0, top), clipped);
}

/** The catalogue's current row. */
const row = (page: Page) =>
  page.locator('#one a[data-nav-row][aria-current="page"]');

const folder = (page: Page, path: string) =>
  page.locator(
    `#one details[data-nav-disclosure="folder:specs:${path}"] > summary`,
  );

/** Commit a changed selection as the host. */
async function commit(page: Page, change: Partial<ViewerSelection>) {
  await page.evaluate((value) => {
    const host = window.viewerHarness.get("one");
    host.setSelection({ ...host.props.selection!, ...value });
  }, change);
}

/** Press a folder segment of the Path row, which reveals the folder. */
async function reveal(page: Page, name: string) {
  // A dispatched click does not scroll the host's page to the button.
  await page
    .locator("#one [data-inspect-path]")
    .getByRole("button", { name, exact: true })
    .dispatchEvent("click");
}

/**
 * Whether an element of the tree shows and stands in the catalogue's view, whatever
 * part of the viewer the host shows, and the host page's own offset.
 */
async function places(page: Page, element = row(page)) {
  await passRenderingUpdates(page);
  return element.evaluate((target) => {
    const pane = target.closest(".mbk-nav-scroll")!;
    const rendered = target.checkVisibility();
    const top =
      target.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    const bottom = top + target.getBoundingClientRect().height;
    return {
      // The browser rounds an offset to a whole pixel.
      shown: rendered && top >= -1 && bottom <= pane.clientHeight + 1,
      host: window.scrollY,
    };
  });
}

/** The wide layout, with the start of the catalogue's tree out of view. */
const WIDE = { width: 1280, clipped: 300 };
/** The compact layout, with the start of the catalogue's sheet out of view. */
const PHONE = { width: 390, clipped: 500 };

test("a new entry and a folder reveal scroll the catalogue, and the host's page stays still", async ({
  page,
}) => {
  await openClipped(page, WIDE, { screenPath: NEAR });
  await commit(page, { screenPath: FAR });
  await expect(row(page)).toContainText(FAR);
  await expect
    .poll(() => places(page))
    .toEqual({ shown: true, host: WIDE.clipped });
  // The row and the folder above it now stand at the catalogue's clipped top.
  await commit(page, { screenPath: NEAR });
  await expect(row(page)).toContainText(NEAR);
  await expect
    .poll(() => places(page))
    .toEqual({ shown: true, host: WIDE.clipped });
  await page
    .locator("#one .mbk-nav-scroll")
    .evaluate((pane) => (pane.scrollTop = pane.scrollHeight));
  await reveal(page, "a");
  await expect(folder(page, "a")).toBeFocused();
  await expect
    .poll(() => places(page, folder(page, "a")))
    .toEqual({ shown: true, host: WIDE.clipped });
});

test("on a phone, the catalogue opens at a new entry, and the host's page stays still", async ({
  page,
}) => {
  await openClipped(page, PHONE, { screenPath: FAR });
  const root = page.locator("#one .mbk[data-drawer]");
  const open = async () => {
    await page
      .locator("#one")
      .getByRole("group", { name: "Canvas controls" })
      .getByRole("button", { name: "Catalogue" })
      .dispatchEvent("click");
    await expect(root).toHaveAttribute("data-drawer", "open");
  };
  // The catalogue starts at its top, so the scroll to the first folder's
  // entry has no room, and only the host's page could bring its row lower.
  await commit(page, { screenPath: NEAR });
  await expect(row(page)).toContainText(NEAR);
  await open();
  await expect
    .poll(() => places(page))
    .toEqual({ shown: true, host: PHONE.clipped });
  await commit(page, { screenPath: FAR });
  await expect(root).toHaveAttribute("data-drawer", "closed");
  await open();
  await expect(row(page)).toContainText(FAR);
  await expect
    .poll(() => places(page))
    .toEqual({ shown: true, host: PHONE.clipped });
});

test("an entry that the host opens while a folder reveal waits shows its own row", async ({
  page,
}) => {
  await openClipped(
    page,
    { ...WIDE, clipped: 0 },
    { screenPath: NEAR, search: "zzz" },
  );
  await expect(folder(page, "a")).toBeHidden();
  await reveal(page, "a");
  // The host answers the reveal's cleared search with another entry.
  await commit(page, { screenPath: FAR, search: "" });
  await expect(folder(page, "a")).toBeVisible();
  await expect(row(page)).toContainText(FAR);
  await expect.poll(() => places(page)).toEqual({ shown: true, host: 0 });
  await expect(folder(page, "a")).not.toBeFocused();
});

test("an entry whose row the host's filter hides leaves the catalogue at the reader's place", async ({
  page,
}) => {
  // The folders that match the search keep the catalogue longer than its view.
  const search = "entry";
  await openClipped(
    page,
    { ...WIDE, clipped: 0 },
    { screenPath: "m-0/entry", search },
  );
  const pane = page.locator("#one .mbk-nav-scroll");
  await pane.evaluate((element) => (element.scrollTop = 200));
  await commit(page, { screenPath: FAR });
  await expect(page.locator("#one h2").first()).toContainText(FAR);
  await expect(row(page)).toBeHidden();
  await passRenderingUpdates(page);
  expect(await pane.evaluate((element) => element.scrollTop)).toBe(200);
});
