import { existsSync, mkdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { tokens } from "@mokly-cloud/tokens/tokens";
import { expect, test } from "@playwright/test";

import { currentDocumentPath } from "@mokly/viewer/data";

import { currentScreen } from "../fixtures/viewer-catalogue";

import { catalogueIndex } from "./catalogue-index";
import { catalogueRoot, outputRoot, screenView } from "./catalogue-paths";
import {
  controlDocumentViolations,
  controlPolicyInput,
} from "./controls-document-policy";
import type { DisabledControls } from "./controls-document-policy";
import { checkDiskOverlay } from "./disk-overlay-policy";
import { serveOutput } from "./disk-requests";
import {
  diskSweepViews,
  generatedHtmlFiles,
  generatedViews,
} from "./disk-views";
import { documentViolations } from "./document-policy";
import { focusPolicyViolations } from "./focus-policy";
import { inventoryPages } from "./product-inventory";
import { gatedControls, pendingSituationPaths } from "./product-situations";
import { settingsDocumentViolations } from "./settings-document-policy";

const screenshots = resolve(catalogueRoot, "../../.context/mockups-smoke");

/** A developer asks for the full-page captures; a CI run writes none. */
const capturesRequested = process.env.MKC_MOCKUP_CAPTURES === "1";

const { views, missingIndexViews } = generatedViews();

/**
 * The drawings whose desktop stage hides views through the Frames filter,
 * with the frames that it shows: the comments of a hidden view turn the
 * Desktop views off, so the stage shows the two mobile views, and an address
 * that names a Desktop view shows the two Desktop views.
 */
const filteredFrames: Readonly<Record<string, number>> = {
  "app/viewer/branch/latest/older": 2,
  "app/viewer/branch/comments/hidden": 2,
  "app/viewer/branch/comments/hidden/thread": 2,
};

/**
 * The drawings whose address names a view, with the viewport of that view,
 * which the compact layout's one frame then shows.
 */
const addressedViewports: Readonly<Record<string, string>> = {
  "app/viewer/branch/latest/older": "desktop",
};

/** Product states whose controls are drawn disabled on purpose. */
const disabledStates = new Set(
  inventoryPages()
    .filter(({ state }) => state === "empty" || state === "loading")
    .map(({ path }) => path),
);

/**
 * The controls one entry draws disabled on purpose: all of them in a product
 * screen's empty or loading state, in a write in flight and in a component's
 * disabled variant, and only the controls that the plan or the deployment
 * keeps disabled where it keeps one so. Every other entry draws each action
 * enabled.
 */
const componentPaths = new Set(
  catalogueIndex().components.map(({ path }) => path),
);

function disabledByDesign(path: string): DisabledControls {
  if (componentPaths.has(path)) return path.endsWith("/disabled") ? "all" : [];
  if (disabledStates.has(path) || pendingSituationPaths.includes(path))
    return "all";
  return gatedControls.get(path) ?? [];
}

test("the complete generated catalogue is present", () => {
  expect(missingIndexViews, "the catalogue index omits required views").toEqual(
    [],
  );
  const files = generatedHtmlFiles();
  const expected = views.map(({ file }) => file);
  expect(files).toEqual([...expected].sort());
  expect(new Set(expected).size).toBe(expected.length);
  expect(
    files.filter((file) =>
      file.startsWith(currentDocumentPath("app/settings/project/")),
    ),
  ).toEqual(
    [
      "app/settings/project",
      "app/settings/project/builds-saving",
      "app/settings/project/empty",
      "app/settings/project/error",
      "app/settings/project/loading",
      "app/settings/project/no-builds",
      "app/settings/project/public",
      "app/settings/project/scope-loading",
      "app/settings/project/visibility/plan",
      "app/settings/project/visibility/plan-admin",
      "app/settings/project/visibility/private",
      "app/settings/project/slug",
      "app/settings/project/slug/conflict",
      "app/settings/project/slug/empty",
      "app/settings/project/slug/error",
      "app/settings/project/slug/loading",
      "app/settings/project/visibility",
    ]
      .flatMap((id) =>
        (["mobile", "desktop"] as const).flatMap((viewport) =>
          (["light", "dark"] as const).map((scheme) =>
            screenView(id, viewport, scheme),
          ),
        ),
      )
      .sort(),
  );
  expect(
    files.filter((file) => !file.startsWith(currentDocumentPath(""))),
  ).toEqual([]);
  for (const retired of [
    "marketing/",
    "explore/",
    "product/workspace/",
    "product/review/",
    "user-flows/marketing/",
  ])
    expect(views.some(({ path }) => path.startsWith(retired))).toBe(false);
});

for (const { file, path, viewport, scheme } of diskSweepViews(views)) {
  test("disk: " + file, async ({ page }) => {
    const mobile = viewport === "mobile";
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({
      width: mobile ? 390 : 1440,
      height: mobile ? 844 : 900,
    });
    const errors: string[] = [];
    await page.route("**/*", serveOutput);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => {
      errors.push(request.url() + " " + (request.failure()?.errorText ?? ""));
    });
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(pathToFileURL(resolve(outputRoot, file)).href);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    expect(await page.evaluate(documentViolations)).toEqual([]);
    await checkDiskOverlay(page);
    if (path.startsWith("app/settings/"))
      expect(await page.evaluate(settingsDocumentViolations)).toEqual([]);
    expect(
      await page.evaluate(
        controlDocumentViolations,
        controlPolicyInput(disabledByDesign(path)),
      ),
    ).toEqual([]);
    // A primary action's label takes the on-accent colour of the tokens: the
    // Canvas signal fill carries its own white label in both schemes.
    const foreground = tokens.color[scheme].onAccent;
    const rgb = [1, 3, 5]
      .map((start) => Number.parseInt(foreground.slice(start, start + 2), 16))
      .join(", ");
    for (const button of await page.getByTestId("firna-button-primary").all()) {
      await expect(button.locator("[dir]").first()).toHaveCSS(
        "color",
        "rgb(" + rgb + ")",
      );
    }
    await expect(page.locator("main")).toBeVisible();
    expect(
      (await page.locator("main").innerText()).trim().length,
    ).toBeGreaterThan(5);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const targets = await page
      .locator("a[href], link[href], img[src]")
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          node instanceof HTMLImageElement
            ? node.src
            : (node as HTMLAnchorElement).href,
        ),
      );
    for (const target of targets)
      if (target.startsWith("file:")) {
        const url = new URL(target);
        expect(
          existsSync(fileURLToPath(url)),
          relative(outputRoot, fileURLToPath(url)),
        ).toBe(true);
        if (url.hash && url.pathname === new URL(page.url()).pathname) {
          expect(
            await page.evaluate(
              (id) => !!document.getElementById(id),
              decodeURIComponent(url.hash.slice(1)),
            ),
          ).toBe(true);
        }
      }
    // A viewer drawing's canvas frames each hold the sample screen and show
    // it: a frame for each view of the screen on a desktop that the Frames
    // filter shows, and on a phone the compact layout's one frame, of the
    // document's viewport or of the view that the address names.
    const drawings = await page.locator(".mokly-viewer").count();
    const sample = '[data-mkc-sample-screen="' + currentScreen.path + '"]';
    const shown =
      drawings *
      (mobile ? 1 : (filteredFrames[path] ?? currentScreen.views.length));
    const frames = page.locator("[data-mokly-stage] [data-canvas-frame]");
    await expect(frames).toHaveCount(shown);
    await expect(frames.locator(sample).filter({ visible: true })).toHaveCount(
      shown,
    );
    if (mobile)
      await expect(
        frames.and(
          page.locator(
            `[data-canvas-frame="${addressedViewports[path] ?? "mobile"}"]`,
          ),
        ),
      ).toHaveCount(shown);
    expect(errors).toEqual([]);
    if (capturesRequested) {
      const screenshot = resolve(screenshots, file + ".png");
      mkdirSync(dirname(screenshot), { recursive: true });
      await page.screenshot({
        path: screenshot,
        fullPage: true,
        animations: "disabled",
      });
    }
    // Check focus outlines after the capture, so their focus rings stay out of it.
    expect(await focusPolicyViolations(page, scheme)).toEqual([]);
  });
}

test("rendered policy rejects invalid screen structure and state copy", async ({
  page,
}) => {
  for (const fixture of [
    "<main><h1>Fixture</h1>" +
      '<section data-mkc-screen="screen"></section>'.repeat(6) +
      "</main>",
    '<main data-child-pages><h1>Fixture</h1><a href="#">Child</a></main>',
    '<main data-mkc-screen="screen"><h1>Fixture</h1><p data-policy-note>Internal note</p></main>',
    '<main data-mkc-screen="screen"><h1>Fixture</h1><p>TODO: wire up real data</p></main>',
    '<main data-catalogue-index><h1>Fixture</h1><section data-mkc-screen="hidden"></section></main>',
    '<main data-mkc-screen="screen"><h1>Failed</h1><section class="fo-state fo-state-problem"><span class="fo-state-glyph">!</span><div class="fo-state-action">Retry</div><details><summary>Details</summary></details></section></main>',
    '<main data-mkc-screen="screen"><h1>Signing you in</h1><div class="fo-wait" aria-busy="true"><div class="fo-state fo-wait-state"><h2 class="fo-state-title fo-wait-title"><span class="fo-pending-label fo-wait-name">Signing you in…</span></h2></div></div></main>',
  ]) {
    await page.setContent(fixture);
    expect((await page.evaluate(documentViolations)).length).toBeGreaterThan(0);
  }
});

test("rendered policy accepts hidden state announcements", async ({ page }) => {
  await page.setContent(
    '<main data-mkc-screen="screen"><h1>Signing you in</h1><div class="fo-wait" aria-busy="true"><span class="fo-pending-label fo-sr-only" role="status">Signing you in…</span><div class="fo-state fo-wait-state"></div></div><section class="fo-state fo-state-problem"><span class="fo-sr-only">Sign-in failed</span></section></main>',
  );
  expect(await page.evaluate(documentViolations)).toEqual([]);
});
