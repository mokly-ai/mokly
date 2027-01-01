import { expect, type Page } from "@playwright/test";

import {
  startSuite,
  stopSuite,
  suiteState,
} from "./browse_navigation_security_fixture.js";
import { test } from "./browser_test.js";
import { LIVE_SANDBOX, untilLive } from "./frame_address.js";
import { expectDestination } from "./navigation_destination.js";
import {
  nestedLiveScriptDenial,
  nestedScriptNotice,
  navigationDenials,
} from "./navigation_error_allowances.js";
import { routeNavigationNestedFrame } from "./navigation_fixture.js";
import { canvasFrame, openPanelTab } from "./workspace_actions.js";

test.beforeAll(startSuite);

test.afterAll(stopSuite);

test.beforeEach(async ({ page, allowBrowserError }) => {
  allowBrowserError(nestedScriptNotice);
  allowBrowserError(nestedLiveScriptDenial);
  await routeNavigationNestedFrame(
    page,
    '<a data-mokly-link="details#section" href="/details" id="cross-marked" target="_top">Marked</a><a href="#ordinary" id="cross-unmarked" target="_top">Ordinary</a><a href="#popup" id="cross-popup" target="_blank">Popup</a><script>parent.__crossScriptRan=true</script>',
  );
});

/** The canonical view address that each popup and in-place step opens. */
const DETAILS_VIEW = "/view/fixture/nested/details/?fragment=section";

/** The `window.open` calls that the stub of `stubWindowOpen` recorded. */
function openCalls(page: Page): Promise<unknown[][] | undefined> {
  return page.evaluate(
    () =>
      (window as typeof window & { __moklyOpenCalls?: unknown[][] })
        .__moklyOpenCalls,
  );
}

/** Replace the shell's `window.open` with a stub that records each call. */
async function stubWindowOpen(page: Page): Promise<void> {
  await page.evaluate(() => {
    const shell = window as typeof window & {
      __moklyOpenCalls?: unknown[][];
    };
    shell.__moklyOpenCalls = [];
    shell.open = (...args: Parameters<typeof window.open>) => {
      shell.__moklyOpenCalls?.push(args);
      return null;
    };
  });
}

/** Forget the calls that the stub recorded. */
async function clearOpenCalls(page: Page): Promise<void> {
  await page.evaluate(() => {
    (
      window as typeof window & { __moklyOpenCalls?: unknown[][] }
    ).__moklyOpenCalls = [];
  });
}

test("modified and explicit targets open only canonical parent-owned contexts", async ({
  page,
}) => {
  // Each popup gets a small document at its address: the check is the
  // address and the opener, not a second shell.
  const popupDocument = (url: URL) =>
    `${url.pathname}${url.search}` === DETAILS_VIEW;
  await page.context().route(popupDocument, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head><link rel="icon" href="data:,"><title>Popup</title></head><body>Popup</body></html>',
    }),
  );
  // Each popup step checks that the page stays on home, so one load serves
  // every popup and both stub steps.
  await page.goto(`${suiteState.navigation.url}/view/fixture/nested/home/`);
  await untilLive(page.locator(canvasFrame("mobile")));
  for (const activation of [
    {
      label: "Meta-click",
      modifiers: ["Meta"] as const,
      selector: "#mock-link",
    },
    {
      label: "Shift-click",
      modifiers: ["Shift"] as const,
      selector: "#mock-link",
    },
    {
      button: "middle" as const,
      label: "middle-click",
      selector: "#mock-link",
    },
    { label: "_blank", selector: "#blank-link" },
    { label: "named", selector: "#named-link" },
  ]) {
    await test.step(activation.label, async () => {
      const opened = page.context().waitForEvent("page");
      await page
        .frameLocator(canvasFrame("mobile"))
        .locator(activation.selector)
        .click({
          ...(activation.button ? { button: activation.button } : {}),
          ...(activation.modifiers
            ? { modifiers: [...activation.modifiers] }
            : {}),
        });
      const popup = await opened;
      await expect(popup).toHaveURL(
        /\/view\/fixture\/nested\/details\/\?fragment=section$/,
      );
      expect(await popup.evaluate(() => window.opener)).toBeNull();
      await popup.close();
      await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
    });
  }
  // The in-place steps below open the same address on the page itself.
  await page.context().unroute(popupDocument);

  await stubWindowOpen(page);
  await test.step("Control-click", async () => {
    // A scripted click gives no reader action, and a new tab needs a recent
    // one, so a real click on the page's heading comes first.
    await page.locator("#mb-main h2").click();
    await page
      .frameLocator(canvasFrame("mobile"))
      .locator("#mock-link")
      .dispatchEvent("click", { button: 0, ctrlKey: true });
    await expect
      .poll(() => openCalls(page))
      .toEqual([[DETAILS_VIEW, "_blank", "noopener"]]);
    await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
  });

  await test.step("named target is opened at its canonical view URL", async () => {
    await clearOpenCalls(page);
    await page
      .frameLocator(canvasFrame("mobile"))
      .locator("#named-link")
      .click();
    await expect
      .poll(() => openCalls(page))
      .toEqual([[DETAILS_VIEW, "DetailsFrame", "noopener"]]);
  });

  // A modified click opens a new tab whatever target the link requests. A
  // check that only waits for a new tab would pass for the named link with
  // the old routing too, because no shell tab has the link's name.
  for (const selector of ["#top-link", "#parent-link", "#named-link"]) {
    await test.step(`Shift-click on ${selector} opens a new tab`, async () => {
      await clearOpenCalls(page);
      await page
        .frameLocator(canvasFrame("mobile"))
        .locator(selector)
        .click({ modifiers: ["Shift"] });
      await expect
        .poll(() => openCalls(page))
        .toEqual([[DETAILS_VIEW, "_blank", "noopener"]]);
      await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
    });
  }

  for (const selector of ["#top-link", "#parent-link"]) {
    await page.goto(`${suiteState.navigation.url}/view/fixture/nested/home/`);
    // A press while the live runtime replaces the body can meet no link.
    await untilLive(page.locator(canvasFrame("mobile")));
    await page.frameLocator(canvasFrame("mobile")).locator(selector).click();
    await expectDestination(page);
  }
});

test("sandboxed direct and nested content cannot escape or invoke parent enhancement", async ({
  page,
  allowBrowserError,
}) => {
  await page.goto(`${suiteState.navigation.url}/view/fixture/nested/home/`);
  const frame = page.frameLocator(canvasFrame("mobile"));
  const element = page.locator(canvasFrame("mobile"));
  // Inspect shows the static document, whose sandbox runs no script.
  await openPanelTab(page, "Inspect");
  await expect(element).toHaveAttribute("sandbox", "allow-same-origin");
  await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(
    await frame
      .locator("body")
      .evaluate(() =>
        Boolean(
          (window as { __consumerScriptRan?: boolean }).__consumerScriptRan,
        ),
      ),
  ).toBe(false);
  // Browse runs the screen live, in the live sandbox on another origin, and
  // its direct and nested content still cannot escape.
  await openPanelTab(page, "Browse");
  await expect(element).toHaveAttribute("sandbox", LIVE_SANDBOX);
  await expect(element).toHaveAttribute("data-mokly-frame-state", "ready");
  navigationDenials(
    allowBrowserError,
    suiteState.navigation.url,
    await element.evaluate(
      (iframe: HTMLIFrameElement) => new URL(iframe.src).origin,
    ),
  );
  const original = page.url();
  const pageCount = page.context().pages().length;
  for (const selector of [
    "#unmarked-top",
    "#unmarked-parent",
    "#unmarked-svg-top",
    "#download-top",
  ]) {
    await frame
      .locator(selector)
      .evaluate((element) =>
        element.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        ),
      );
  }
  await frame
    .locator("#top-form button")
    .evaluate((element) =>
      element.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      ),
    );

  for (const [nested, selectors] of [
    ["#srcdoc-nested", ["#srcdoc-marked", "#srcdoc-unmarked", "#srcdoc-popup"]],
    ["#local-nested", ["#local-base", "#local-marked", "#local-unmarked"]],
    ["#generated-nested", ["#return-link"]],
    ["#cross-nested", ["#cross-marked", "#cross-unmarked", "#cross-popup"]],
  ] as const) {
    const child = frame.frameLocator(nested);
    for (const selector of selectors) {
      await child
        .locator(selector)
        .evaluate((element) =>
          element.dispatchEvent(
            new MouseEvent("click", { bubbles: true, cancelable: true }),
          ),
        );
    }
  }
  expect(page.url()).toBe(original);
  expect(page.context().pages()).toHaveLength(pageCount);
  await expect(page.locator("#mb-main h2")).toHaveText("Home");
});

test("an external link opens in a new tab and the mockup stays in its frame", async ({
  page,
}) => {
  const external = "https://cross-origin.example.test/nested.html";
  await page.context().route(external, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head><link rel="icon" href="data:,"><title>External</title></head><body>External</body></html>',
    }),
  );
  await page.goto(`${suiteState.navigation.url}/view/fixture/nested/home/`);
  const frame = page.frameLocator(canvasFrame("mobile"));
  const opened = page.context().waitForEvent("page");
  await frame.locator("#external-self").click();
  const tab = await opened;
  await expect(tab).toHaveURL(external);
  expect(await tab.evaluate(() => window.opener)).toBeNull();
  await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
  await expect(frame.locator("#home")).toBeVisible();
});
