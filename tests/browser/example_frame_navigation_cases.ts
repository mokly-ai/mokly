import { expect, type Locator, type Page } from "@playwright/test";

import { test as baseTest } from "./browser_test.js";
import { unexpectedDocumentScripts } from "./design_fixture.js";
import { frameAddress, LIVE_SANDBOX, untilLive } from "./frame_address.js";
import {
  canvasFrame,
  chooseViewport,
  expectCanvasViewport,
} from "./workspace_actions.js";

const SETTINGS = "example/screens/workspace-settings";
const DETAILS = "example/screens/details";
const WELCOME = "example/screens/welcome";

async function tabTo(page: Page, link: Locator): Promise<void> {
  for (let step = 0; step < 50; step += 1) {
    await page.keyboard.press("Tab");
    if (await link.evaluate((node) => node === document.activeElement)) return;
  }
  throw new Error("Demo link was not reachable with Tab");
}

/** Run the same frame navigation journey on Serve and copied static output. */
export function registerExampleFrameNavigation(
  test = baseTest,
  mode: "serve" | "static" = "serve",
) {
  const unexpectedScripts =
    mode === "static"
      ? 'script:not([src="/mokly-viewer/client/frame-probe.js"])'
      : unexpectedDocumentScripts();
  for (const viewport of ["mobile", "desktop"] as const) {
    test(`${viewport}: demo links update Browse history and retain the viewport`, async ({
      page,
    }) => {
      const at = (path: string, fragment = "") =>
        `/view/${path}/?${fragment ? `fragment=${fragment}&` : ""}viewport=${viewport}`;
      await page.setViewportSize({ width: 1600, height: 1000 });
      await page.goto(`/view/${SETTINGS}/`);
      await chooseViewport(page, viewport);
      const iframe = page.locator(canvasFrame(viewport));
      const frame = iframe.contentFrame();
      // The check reads the address of the document that the frame shows,
      // so it names the page in view, not only the page that `src` opened.
      const expectFrameRoute = (entry: string, fragment = "") =>
        expect
          .poll(async () => {
            const shown = new URL(await frameAddress(iframe));
            return `${shown.pathname}${shown.hash}`;
          })
          .toBe(
            `/static/mokly-generated/${entry}/index.${viewport}.html${fragment}`,
          );
      await frame
        .getByRole("link", { name: "Review catalogue details" })
        .click();
      await expect(page).toHaveURL(at(DETAILS));
      await expectFrameRoute(DETAILS);
      // The live runtime replaces the page's body, and with it the element
      // that holds focus, so focus moves once the new page runs live.
      await untilLive(iframe);
      const returnLink = frame.getByRole("link", {
        name: "Return to welcome",
        exact: true,
      });
      await returnLink.and(frame.locator("[data-mokly-link-control]")).focus();
      const focused = returnLink.and(frame.locator(".example-text-link"));
      await tabTo(page, focused);
      await expect(focused).toHaveCSS("outline-style", "none");
      await expect(focused).not.toHaveCSS("box-shadow", "none");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(at(WELCOME));
      await expectFrameRoute(WELCOME);
      const row = page.locator(
        `a[data-nav-row][data-route="${WELCOME}/index.html"]`,
      );
      await expect(row).toHaveAttribute("aria-current", "page");
      await expect(row).toBeVisible();
      await expectCanvasViewport(page, viewport);
      await page.goBack();
      await expect(page).toHaveURL(at(DETAILS));
      await expectFrameRoute(DETAILS);
      await expect(focused).toBeVisible();
      await page.goForward();
      await expect(row).toHaveAttribute("aria-current", "page");
      await expectFrameRoute(WELCOME);
      await frame
        .getByRole("link", { name: "Open the details screen" })
        .click();
      await expect(page).toHaveURL(at(DETAILS, "details"));
      await expectFrameRoute(DETAILS, "#details");
      await expect(frame.locator(unexpectedScripts)).toHaveCount(0);
      // Serve runs a screen live in Browse, in the live sandbox. A static
      // build on one origin runs no script in its frames.
      if (mode === "serve")
        await expect(iframe).toHaveAttribute("sandbox", LIVE_SANDBOX);
      else
        expect(
          (await iframe.getAttribute("sandbox"))?.split(/\s+/u),
        ).not.toContain("allow-scripts");
      await expectCanvasViewport(page, viewport);
    });
  }
}
