import { expect, type Page } from "@playwright/test";

import { shellRoot } from "./browse_assertions.js";
import { test } from "./browser_test.js";
import { searchCatalogue, searchField } from "./catalogue_search.js";
import { untilLive } from "./frame_address.js";
import { expectDestination } from "./navigation_destination.js";
import { nestedScriptNotice } from "./navigation_error_allowances.js";
import {
  routeNavigationNestedFrame,
  startNavigationFixture,
  type NavigationFixture,
} from "./navigation_fixture.js";
import { useCaseStepFrame } from "./use_case_steps.js";
import {
  canvasFrame,
  expectFrameSource,
  chooseScheme,
  chooseViewport,
  DOCUMENT_FRAME,
} from "./workspace_actions.js";

let navigation: NavigationFixture;

test.beforeAll(async () => {
  navigation = await startNavigationFixture();
});

test.afterAll(async () => {
  await navigation?.close();
});

test.beforeEach(async ({ page, allowBrowserError }) => {
  allowBrowserError(nestedScriptNotice);
  await routeNavigationNestedFrame(page);
});

test("MockLink navigation reveals the destination and preserves shell state", async ({
  page,
}) => {
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  await chooseViewport(page, "mobile");
  // The appearance leaves each canvas frame's own scheme; the Mobile · Dark
  // frame holds the link.
  await chooseScheme(page, "dark");
  const mobile = page.locator(canvasFrame("mobile", "dark"));
  await expect(mobile).toHaveAttribute("data-mokly-frame-state", "ready");
  const browse = page.getByRole("tab", { name: "Browse", exact: true });
  await expect(browse).toHaveAttribute("aria-selected", "true");
  const other = page.locator('details[data-nav-folder="folder:other"]');
  await other.evaluate((element: HTMLDetailsElement) => {
    element.open = true;
  });
  await searchCatalogue(page, "home");
  await page.click('[data-filter="changed"]');
  const detailsRow = page.locator(
    'a[data-nav-row][data-route="fixture/nested/details/index.html"]',
  );
  await expect(detailsRow).toBeHidden();
  await page
    .frameLocator(canvasFrame("mobile", "dark"))
    .locator("#mock-link")
    .click();

  // The destination's address names the kept Mobile viewport.
  await expect(page).toHaveURL(
    /\/view\/fixture\/nested\/details\/\?fragment=section&viewport=mobile$/,
  );
  await expect(page.locator("#mb-main h2")).toHaveText("Details");
  await expect(page.locator("[data-inspect-path] code")).toHaveText(
    "fixture/nested/details",
  );
  await expect(detailsRow).toHaveAttribute("aria-current", "page");
  await expect(detailsRow).toBeVisible();
  await expect(searchField(page)).toHaveValue("");
  await expect(page.locator('[data-filter="all"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(other).toHaveAttribute("open", "");
  for (const ancestor of await detailsRow
    .locator("xpath=ancestor::details")
    .all()) {
    await expect(ancestor).toHaveAttribute("open", "");
  }
  await expect(browse).toHaveAttribute("aria-selected", "true");
  // The Frames filter keeps the Mobile column alone on the canvas.
  await expect(page.locator(canvasFrame("desktop", "dark"))).toBeHidden();
  await expect(mobile).toBeVisible();
  await expect(page.locator(shellRoot)).toHaveAttribute(
    "data-mokly-color-scheme",
    "dark",
  );
  await expectFrameSource(
    mobile,
    /details\/index\.mobile\.dark\.html#section$/,
  );

  await page.goBack();
  await expect(page.locator("#mb-main h2")).toHaveText("Home");
  await page.goForward();
  await expect(detailsRow).toHaveAttribute("aria-current", "page");
});

test("keyboard navigation retains constraints that already show the destination", async ({
  page,
}) => {
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  await searchCatalogue(page, "details");
  await page.frameLocator(canvasFrame("mobile")).locator("#mock-link").focus();
  await page.keyboard.press("Enter");

  await expectDestination(page);
  await expect(searchField(page)).toHaveValue("details");
  await expect(page.locator('[data-filter="all"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.locator(
      'a[data-nav-row][data-route="fixture/nested/details/index.html"]',
    ),
  ).toHaveAttribute("aria-current", "page");
});

test("raw native links navigate from desktop, area, SVG, flow, and legacy frames", async ({
  page,
}) => {
  await navigateFrom(page, canvasFrame("desktop"), "#raw-link");
  await navigateFrom(page, canvasFrame("mobile"), "#area-link", true);
  await navigateFrom(page, canvasFrame("mobile"), "#svg-link");

  await page.goto(`${navigation.url}/view/fixture/nested/tour/`);
  await expect(useCaseStepFrame(page, 1)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  await untilLive(useCaseStepFrame(page, 1));
  await useCaseStepFrame(page, 1).contentFrame().locator("#raw-link").click();
  await expectDestination(page);

  // A page stands on the canvas as one reading frame.
  await page.goto(`${navigation.url}/view/guide/`);
  await expect(page.locator("[data-mokly-stage] iframe")).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  await page
    .frameLocator("[data-mokly-stage] iframe")
    .locator("#legacy-link")
    .click();
  await expectDestination(page);
});

test("logical activation stays host-owned during a frame source handoff", async ({
  page,
}) => {
  let releaseRequest = () => {};
  let reportRequest = () => {};
  const requestStarted = new Promise<void>((resolve) => {
    reportRequest = resolve;
  });
  const requestReleased = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  // A screen's frames keep their own scheme; the appearance hands a Markdown
  // document's reading frame the render of the chosen scheme in the same
  // element. The example's workspace guide links the welcome screen.
  await page.route(
    "**/static/mokly-generated/example/workspace-guide/index.dark.html",
    async (route) => {
      reportRequest();
      await requestReleased;
      await route.continue();
    },
  );

  try {
    await page.goto("/view/example/workspace-guide/");
    const reading = page.locator(DOCUMENT_FRAME);
    await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
    await chooseScheme(page, "dark");
    await requestStarted;
    await expect(reading).toHaveAttribute("data-mokly-frame-state", "loading");
    await page
      .frameLocator(DOCUMENT_FRAME)
      .getByRole("link", { name: "welcome screen", exact: true })
      .evaluate((element) =>
        element.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        ),
      );

    await expect(page).toHaveURL(/\/view\/example\/screens\/welcome\/$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/view\/example\/workspace-guide\/$/);
    await expect(page.locator("#mb-main h2")).toHaveText("Workspace guide");
  } finally {
    releaseRequest();
  }
});

async function navigateFrom(
  page: Page,
  frameSelector: string,
  linkSelector: string,
  dispatch = false,
): Promise<void> {
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  await expect(page.locator(frameSelector)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  // A press while the live runtime replaces the body can meet no link.
  await untilLive(page.locator(frameSelector));
  const link = page.frameLocator(frameSelector).locator(linkSelector);
  if (dispatch) {
    await link.evaluate((element) =>
      element.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      ),
    );
  } else {
    await link.click();
  }
  await expectDestination(page);
}
