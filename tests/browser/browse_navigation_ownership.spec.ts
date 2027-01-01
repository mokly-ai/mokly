import { expect, type Locator } from "@playwright/test";

import { test } from "./browser_test.js";
import { inFrame } from "./frame_address.js";
import { untilFrameLoads } from "./frame_load.js";
import { expectDestination } from "./navigation_destination.js";
import {
  nestedLiveScriptDenial,
  nestedScriptNotice,
  renderedNestedDocument,
} from "./navigation_error_allowances.js";
import {
  routeNavigationNestedFrame,
  startNavigationFixture,
  type NavigationFixture,
} from "./navigation_fixture.js";
import {
  canvasFrame,
  chooseScheme,
  DOCUMENT_FRAME,
  openPanelTab,
  openPropsTab,
} from "./workspace_actions.js";

let navigation: NavigationFixture;

test.beforeAll(async () => {
  navigation = await startNavigationFixture();
});

test.afterAll(async () => {
  await navigation.close();
});

test.beforeEach(async ({ page, allowBrowserError }) => {
  allowBrowserError(nestedScriptNotice);
  allowBrowserError(nestedLiveScriptDenial);
  await routeNavigationNestedFrame(
    page,
    '<a data-mokly-link="details#section" href="/details" id="cross-marked" target="_top">Marked</a><a href="#ordinary" id="cross-unmarked" target="_top">Ordinary</a><a href="#popup" id="cross-popup" target="_blank">Popup</a><script>parent.__crossScriptRan=true</script>',
  );
});

/**
 * Whether the shell takes a press on a link of the frame's document. The
 * press then does nothing, so the frame keeps its document. A same-origin
 * document may run no script of its own, so the test's listener runs from
 * the shell's page there, and from the document itself on another origin.
 */
async function shellTakesLink(
  frame: Locator,
  selector: string,
): Promise<boolean> {
  const same = await frame.evaluate((iframe: HTMLIFrameElement, link) => {
    const doc = iframe.contentDocument;
    if (!doc) return null;
    let prevented = false;
    doc.addEventListener(
      "click",
      (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    doc
      .querySelector(link)!
      .dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    return prevented;
  }, selector);
  if (same !== null) return same;
  return inFrame(
    frame,
    (link) => {
      let prevented = false;
      document.addEventListener(
        "click",
        (event) => {
          prevented = event.defaultPrevented;
          event.preventDefault();
        },
        { once: true },
      );
      document
        .querySelector(link)!
        .dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        );
      return prevented;
    },
    selector,
  );
}

test("an unowned document in a reading frame stays frame-owned during a scheme handoff", async ({
  page,
}) => {
  let releaseRequest = () => {};
  const requestReleased = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  // The appearance hands the reading frame the document of the chosen scheme
  // in the same element, and that document waits until the test releases it.
  const requestStarted = page.waitForRequest(
    "**/static/mokly-generated/example/workspace-guide/index.dark.html",
  );
  await page.route(
    "**/static/mokly-generated/example/workspace-guide/index.dark.html",
    async (route) => {
      await requestReleased;
      await route.continue();
    },
  );
  try {
    await page.goto("/view/example/workspace-guide/");
    const reading = page.locator(DOCUMENT_FRAME);
    await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
    // The frame navigates itself to a document that the shell did not give it.
    const unowned = await untilFrameLoads(reading, () =>
      reading.evaluate((iframe: HTMLIFrameElement) =>
        iframe.contentWindow!.location.assign(
          "/static/mokly-generated/example/screens/welcome/index.mobile.html",
        ),
      ),
    );
    expect(unowned).toMatch(/\/screens\/welcome\/index\.mobile\.html$/);
    const link = "[data-mokly-link]";
    await chooseScheme(page, "dark");
    await requestStarted;
    await expect(reading).toHaveAttribute("data-mokly-frame-state", "loading");

    expect(await shellTakesLink(reading, link)).toBe(false);
    await expect(page).toHaveURL(/\/view\/example\/workspace-guide\/$/);

    releaseRequest();
    await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
    expect(await shellTakesLink(reading, link)).toBe(true);
  } finally {
    releaseRequest();
  }
});

test("an unowned frame document stays frame-owned during shell replacement", async ({
  page,
  allowBrowserError,
}) => {
  allowBrowserError(renderedNestedDocument);
  // A Props edit replaces each shown frame's document with the edit's
  // render; a canvas frame keeps its own scheme through an appearance change.
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  const element = page.locator(canvasFrame("mobile"));
  const frame = page.frameLocator(canvasFrame("mobile"));

  let releaseRequest = () => {};
  let reportRequest = () => {};
  const requestStarted = new Promise<void>((resolve) => {
    reportRequest = resolve;
  });
  const requestReleased = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  // The render of the Mobile · Light frame waits until the test releases it.
  await page.route(
    (url) =>
      /^\/mokly-viewer\/components\/renders\/[^/]+\/static\/mokly-generated\/fixture\/nested\/home\/index\.mobile\.html$/u.test(
        url.pathname,
      ),
    async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      reportRequest();
      await requestReleased;
      await route.continue();
    },
  );

  try {
    const props = await openPropsTab(page);
    // Inspect shows the static document, which a change of the tab loads in
    // a new element. The frame then navigates itself to a document that the
    // shell did not give it.
    await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
    await untilFrameLoads(element, () =>
      element.evaluate((iframe: HTMLIFrameElement) =>
        iframe.contentWindow!.location.assign(
          "/static/mokly-generated/fixture/nested/details/index.mobile.html",
        ),
      ),
    );
    await expect(frame.locator("#extra-link")).toBeVisible();
    const note = props.getByRole("textbox", { name: "note" });
    await expect(note).toBeEditable();
    await note.fill("Edited");
    await requestStarted;
    await expect(element).toHaveAttribute("data-mokly-frame-state", "loading");

    expect(await shellTakesLink(element, "#extra-link")).toBe(false);
    await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
    await expect(page.locator("#mb-main h2")).toHaveText("Home");

    releaseRequest();
    await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
    await expect(frame.locator("#note")).toHaveText("Edited");
    // A link follows in the Browse tab.
    await openPanelTab(page, "Browse");
    await frame.locator("#mock-link").click();
    await expectDestination(page);
  } finally {
    releaseRequest();
  }
});
