import { pathToFileURL } from "node:url";

import { paletteColors } from "@mokly-cloud/tokens/palettes";
import { expect, test } from "@playwright/test";

import { sample } from "../fixtures/product";
import { publication } from "../fixtures/publications";
import { currentScreen } from "../fixtures/viewer-catalogue";

import { screenFile } from "./catalogue-paths";
import type { Scheme } from "./catalogue-paths";
import { rgb } from "./color-metrics";
import {
  controlDocumentViolations,
  controlPolicyInput,
} from "./controls-document-policy";
import { canvasFrameViolations } from "./viewer-measures";

/**
 * The ready canvas of a branch's publication: the frames of the current
 * screen with the view that each shows, the floating catalogue, the right
 * panel, the compact layout's entry bar and dock, and the package's closed
 * search in the catalogue, each control a native control or a picture of itself. The
 * chrome around every viewer screen is checked in `viewer.spec.ts`.
 */

/**
 * The frames that the ready canvas shows of Home in each document, by name,
 * with the scheme of the view that each shows. Home is drawn in light and
 * dark, so Mokly publishes both views in each viewport. A desktop document
 * shows all four frames, each in its own scheme whatever the document's
 * scheme is, so no frame keeps a light view that `Light only` would name. A
 * phone shows the compact layout's one frame, the mobile frame of the
 * document's scheme, named after the screen's slug.
 */
const readyFrames = {
  "desktop light": [
    ["Desktop · Light", "light"],
    ["Mobile · Light", "light"],
    ["Desktop · Dark", "dark"],
    ["Mobile · Dark", "dark"],
  ],
  "desktop dark": [
    ["Desktop · Light", "light"],
    ["Mobile · Light", "light"],
    ["Desktop · Dark", "dark"],
    ["Mobile · Dark", "dark"],
  ],
  "mobile light": [["home · Mobile · Light", "light"]],
  "mobile dark": [["home · Mobile · Dark", "dark"]],
} as const satisfies Record<string, readonly (readonly [string, Scheme])[]>;

/** The size of Mokly's canvas frame of each viewport, the drawing's documents. */
const frameDocument = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

for (const viewport of ["desktop", "mobile"] as const)
  for (const scheme of ["light", "dark"] as const) {
    const url = pathToFileURL(
      screenFile("app/viewer/branch", viewport, scheme),
    ).href;
    const label = `${viewport} ${scheme}` as const;
    const size = {
      width: viewport === "mobile" ? 390 : 1440,
      height: viewport === "mobile" ? 844 : 900,
    };

    test(
      "the ready canvas renders the published catalogue: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url);
        const viewer = page.locator(".mokly-viewer");
        await expect(viewer).toBeVisible();
        // Each frame records the scheme of the view it shows, and its sample
        // paints that view's palette, whatever the document's scheme is.
        const frames = viewer.locator("[data-mokly-stage] [data-canvas-frame]");
        const expected = readyFrames[label];
        await expect(frames).toHaveCount(expected.length);
        for (const [name, shown] of expected) {
          const frame = viewer
            .locator("[data-mokly-stage]")
            .getByRole("figure", { name });
          await expect(frame, name).toHaveAttribute(
            "data-preview-color-scheme",
            shown,
          );
          const palette = paletteColors(shown);
          const screen = frame.locator(
            '[data-mkc-sample-screen="' + currentScreen.path + '"]',
          );
          await expect(screen, name).toBeVisible();
          await expect(screen, name).toHaveCSS(
            "background-color",
            rgb(palette.surface),
          );
          await expect(screen, name).toHaveCSS("color", rgb(palette.text));
        }
        await expect(
          viewer.getByText("Light only").filter({ visible: true }),
        ).toHaveCount(0);
        // The workspace, the dock and the catalogue's sheet run no script:
        // every control that they draw is a native control or a picture of
        // itself. The change stepper's step past the first change is a
        // disabled button.
        for (const part of ["[data-workspace]", "[data-canvas-dock]"])
          await expect(
            viewer
              .locator(part)
              .getByRole("button", { disabled: false, includeHidden: true }),
            part,
          ).toHaveCount(0);
        for (const name of ["Expand catalogue", "Close catalogue"])
          await expect(
            viewer.getByRole("img", { name, includeHidden: true }),
            name,
          ).toHaveCount(1);
        if (viewport === "desktop") {
          await expect(
            viewer.getByRole("group", { name: "Zoom" }).getByRole("img"),
          ).toHaveCount(3);
          // The right panel shows Browse, the tab that a full page load
          // opens, before Inspect, and the Browse tab's head and Frames filter
          // name the screen's frames. Changes is a section of Browse and no
          // tab.
          const panel = viewer.getByRole("region", { name: "Panel" });
          await expect(
            panel.getByRole("img", { name: "Browse" }),
          ).toHaveAttribute("aria-current", "true");
          await expect(
            panel.getByRole("img", { name: "Inspect" }),
          ).toBeVisible();
          await expect(
            panel.getByRole("heading", { level: 3, name: "Changes" }),
          ).toBeVisible();
          await expect(
            panel.getByRole("img", { name: "Changes", exact: true }),
          ).toHaveCount(0);
          await expect(
            panel.getByRole("heading", { level: 2, name: "Home" }),
          ).toBeVisible();
          const filter = panel.getByRole("group", { name: "Frames" });
          for (const toggle of ["Mobile", "Desktop", "Light", "Dark"])
            await expect(
              filter.getByRole("checkbox", { name: toggle }),
            ).toBeChecked();
        } else {
          // The compact layout picks the frame in the entry bar and holds
          // Catalogue, the panel's tab, Browse, and Fit in its dock.
          await expect(
            viewer
              .getByRole("combobox", { name: "Frame" })
              .getByRole("option", { selected: true }),
          ).toHaveText(scheme === "dark" ? "Mobile · Dark" : "Mobile · Light");
          const dock = viewer.getByRole("group", { name: "Canvas controls" });
          for (const control of ["Catalogue", "Browse", "Fit"])
            await expect(
              dock.getByRole("img", { name: control }),
            ).toBeVisible();
        }
        // The change stepper gives Home's place among the changed screens, on
        // the canvas beside the panel and above a phone's dock.
        await expect(
          viewer.getByRole("group", { name: "Changes", exact: true }),
        ).toContainText("Change 1 of 2");
        await expect(
          page.getByRole("heading", { level: 1, includeHidden: true }),
        ).toHaveText(sample.project + " · " + publication.branch);
        // The full pill shows the branch, and both pills name the commit.
        if (viewport === "desktop")
          await expect(
            page.getByText(publication.branch, { exact: true }),
          ).toBeVisible();
        await expect(
          page.getByRole("button", {
            name: publication.branch + ", " + publication.sha,
          }),
        ).toBeVisible();
        // The catalogue's search is closed, and its toggle is a picture of
        // itself, because a static search never opens. At 390px it stands in
        // the closed sheet, and no part of the bar searches the catalogue.
        const search = viewer.getByRole("img", {
          name: "Search catalogue",
          exact: true,
        });
        await expect(search).toBeVisible({ visible: viewport === "desktop" });
        await expect(
          viewer.getByRole("banner").getByLabel("Search catalogue"),
        ).toHaveCount(0);
        await expect(
          viewer.getByRole("searchbox", { name: "Search catalogue" }),
        ).toBeHidden();
        await expect(
          viewer.getByRole("button", {
            name: "Search catalogue",
            includeHidden: true,
          }),
        ).toHaveCount(0);
      },
    );

    test(
      "the ready canvas holds its frames clear of its floating controls in Mokly's frame: " +
        label,
      async ({ page }) => {
        await page.setViewportSize(frameDocument[viewport]);
        await page.goto(url);
        await expect
          .poll(() => page.evaluate(canvasFrameViolations))
          .toEqual([]);
      },
    );
  }

test("History keeps its name and its tooltip, which the control policy checks", async ({
  page,
}) => {
  const input = controlPolicyInput();
  const url = pathToFileURL(screenFile("app/viewer/branch", "desktop")).href;
  for (const [part, problem] of [
    ["aria-label", "action label required"],
    ["title", "icon-only action needs its name as its tooltip"],
  ] as const) {
    await page.goto(url);
    expect(await page.evaluate(controlDocumentViolations, input)).toEqual([]);
    await page
      .locator('[title="History"] [aria-label="History"]')
      .evaluate(
        (node, name) =>
          (name === "title" ? node.closest("[title]") : node)?.removeAttribute(
            name,
          ),
        part,
      );
    expect(await page.evaluate(controlDocumentViolations, input)).toContain(
      problem,
    );
  }
});

/** The drawings of the right panel on Inspect and on the cloud's Agent tab. */
const panelPaths = ["app/viewer/branch", "app/viewer/branch/agent"] as const;

/**
 * The right panel's width on each side of the package's 73.75rem panel step,
 * where the panel narrows from 312px to 284px, as the window's width and the
 * width of every tab.
 */
const panelSteps = [
  [1000, 284],
  [1179, 284],
  [1180, 312],
] as const;

test("the right panel keeps one width on Inspect and the Agent tab on each side of the panel step", async ({
  page,
}) => {
  for (const [width, expected] of panelSteps) {
    await page.setViewportSize({ width, height: frameDocument.desktop.height });
    for (const path of panelPaths) {
      await page.goto(pathToFileURL(screenFile(path, "desktop")).href);
      const panel = page.locator('[data-floating-panel="right"]');
      await expect
        .poll(
          () => panel.evaluate((node) => node.getBoundingClientRect().width),
          { message: path + " at " + width + "px" },
        )
        .toBe(expected);
    }
  }
});

test("the frames stay clear of the right panel on Inspect and the Agent tab", async ({
  page,
}) => {
  await page.setViewportSize(frameDocument.desktop);
  for (const path of panelPaths) {
    await page.goto(pathToFileURL(screenFile(path, "desktop")).href);
    await expect
      .poll(() => page.evaluate(canvasFrameViolations), { message: path })
      .toEqual([]);
  }
});

test("the narrowest Agent panel shows the full pull request action", async ({
  page,
}) => {
  const path = "app/viewer/branch/agent/from-main";
  await page.goto(pathToFileURL(screenFile(path, "desktop")).href);
  const panel = page.locator('[data-floating-panel="right"]');
  // The static drawing has no drag handler. Apply the viewer's minimum width.
  await panel.evaluate((node) =>
    node.style.setProperty("--mbk-resized-panel-width", "240px"),
  );
  await expect(panel).toHaveCSS("width", "240px");
  const action = panel.getByRole("link", { name: "Open pull request" });
  await expect(action).toBeInViewport({ ratio: 1 });
});
