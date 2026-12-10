import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  canvasFrame,
  chooseScheme,
  chooseViewport,
} from "./workspace_actions.js";

const SCHEMES = ["light", "dark"] as const;

type Viewport = "mobile" | "desktop";
type Scheme = (typeof SCHEMES)[number];

/** Read the rendered scheme and the background that the demo paints. */
async function paintedFrame(
  page: Page,
  viewport: Viewport,
  scheme: Scheme,
): Promise<{ appearance: string | null; background: string }> {
  return await page
    .frameLocator(canvasFrame(viewport, scheme))
    .locator("body")
    .evaluate((node) => ({
      appearance:
        node
          .querySelector("[data-example-renderer]")
          ?.getAttribute("data-color-scheme") ?? null,
      background: getComputedStyle(node).backgroundColor,
    }));
}

/** The document the frame actually shows, including history-replacing swaps. */
async function frameSource(
  page: Page,
  viewport: Viewport,
  scheme: Scheme,
): Promise<string> {
  return await page
    .locator(canvasFrame(viewport, scheme))
    .evaluate(
      (frame: HTMLIFrameElement) =>
        frame.contentWindow?.location.href ?? frame.src,
    );
}

const BACKGROUNDS: Record<Scheme, string> = {
  light: "rgb(247, 247, 243)",
  dark: "rgb(18, 21, 20)",
};

test("each canvas frame keeps a selected screen in its own scheme, paints each layout, and names the light-only fallback", async ({
  page,
}) => {
  const viewport = "desktop";
  const entryPath = "example/screens/welcome";
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`/view/${entryPath}/`);
  await chooseViewport(page, viewport);
  const row = page.locator(
    `a[data-nav-row][data-route="${entryPath}/index.html"]`,
  );
  await expect(row).toHaveAttribute("aria-current", "page");
  for (const scheme of SCHEMES)
    await expect(page.locator(canvasFrame(viewport, scheme))).toBeVisible();

  for (const choice of ["dark", "light", "dark"] as const) {
    await chooseScheme(page, choice);
    for (const scheme of SCHEMES) {
      await expect
        .poll(() => frameSource(page, viewport, scheme))
        .toMatch(scheme === "dark" ? /\.dark\.html$/ : /(?<!dark)\.html$/);
      await expect
        .poll(() => paintedFrame(page, viewport, scheme))
        .toEqual({
          appearance: scheme,
          background: BACKGROUNDS[scheme],
        });
    }
  }

  // The scheme choices keep the address, which names the chosen viewport.
  await expect(row).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveURL(`/view/${entryPath}/?viewport=${viewport}`);

  // Mobile frames use the same scheme as their own document.
  await chooseViewport(page, "mobile");
  for (const scheme of SCHEMES)
    await expect
      .poll(() => paintedFrame(page, "mobile", scheme))
      .toEqual({
        appearance: scheme,
        background: BACKGROUNDS[scheme],
      });

  await page.goto("/view/example/screens/workspace-settings/");
  for (const shown of ["desktop", "mobile"] as const) {
    await chooseViewport(page, shown);
    const dark = page
      .getByRole("group", { name: "Frames", exact: true })
      .getByRole("checkbox", { name: /^Dark/u });
    await expect(dark).toBeDisabled();
    await expect(dark).toHaveAccessibleName(/light only/iu);
    await expect
      .poll(() => frameSource(page, shown, "light"))
      .toMatch(/(?<!dark)\.html$/u);
    await expect
      .poll(() => paintedFrame(page, shown, "light"))
      .toEqual({
        appearance: "light",
        background: BACKGROUNDS.light,
      });
  }
});
