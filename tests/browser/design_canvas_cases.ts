import { expect, type Page } from "@playwright/test";

import type { test as baseTest } from "./browser_test.js";
import { builtCatalogueDelivery } from "./design_fixture.js";

/** The document of a design entry in one viewport, in the delivery under test. */
export type DesignDocument = (entryPath: string, viewport: string) => string;

/** A frame of a Canvas stage, by its id. */
const stageFrame = (page: Page, id: string) =>
  page.locator(`.cv-frame[data-cv-frame="${id}"]`);

/** A toggle of the Frames filter, by the frames that it shows. */
const framesToggle = (page: Page, frames: string) =>
  page.locator(`[data-cv-frames="${frames}"]`);

/**
 * The Canvas artboards' native controls and measurements: the Frames filter
 * hides the frames that it turns off, also the frame that the compact frame
 * picker shows, and keeps one row per scheme; the frame picker lists a
 * screen's Mobile frames first; a Dark phone picks a screen's Mobile · Dark
 * and a chosen variant's Dark frame; a frame below 60% draws no highlight
 * labels; the head of a phone's Layers tree names the picked frame, and a
 * pick of another frame clears a selection, which Serve alone checks; the
 * frames other than the active one dim in the canvas colour, and none dims
 * while the Frames filter hides the active frame, which Serve alone checks
 * too; and a selection's box model and padding redline follow the selected
 * element's own box.
 */
export function registerCanvasCases(
  test: typeof baseTest,
  design: DesignDocument,
) {
  test("mobile: the frame picker lists a screen's Mobile frames first, Light before Dark", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(design("design/canvas/overview", "mobile"));
    await expect(
      page.getByRole("combobox", { name: "Frame" }).locator("option"),
    ).toHaveText([
      "Mobile · Light",
      "Mobile · Dark",
      "Desktop · Light",
      "Desktop · Dark",
    ]);
  });

  test("mobile dark: a phone picks a screen's Mobile · Dark and a chosen variant's Dark frame, or the frame that a selection or the Frames filter keeps", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [entry, opened] of [
      ["design/canvas/overview", "mobile-dark"],
      // Choosing Disabled selects its row's frame of the Dark scheme.
      ["design/canvas/stage/component-set/disabled", "disabled-dark"],
      // The Frames filter turns Dark off.
      ["design/canvas/inspect/frames", "mobile-light"],
      // The selected instance lies on Mobile · Light.
      ["design/canvas/inspect/sections", "mobile-light"],
    ] as const) {
      await page.goto(design(entry, "mobile.dark"));
      await expect(
        page.getByRole("combobox", { name: "Frame" }),
        entry,
      ).toHaveValue(opened);
      await expect(
        page.locator(".cv-frame[data-cv-frame]:visible"),
        entry,
      ).toHaveAttribute("data-cv-frame", opened);
    }
  });

  test("mobile: a picked desktop frame draws the highlight without its labels", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(design("design/canvas/inspect/frames", "mobile"));
    const labels = (id: string) =>
      stageFrame(page, id).locator(".mbk-highlight-label:visible");
    await expect(labels("mobile-light")).toHaveCount(2);
    await page
      .getByRole("combobox", { name: "Frame" })
      .selectOption("desktop-light");
    await expect(
      stageFrame(page, "desktop-light").locator(".mbk-highlight-mask"),
    ).toBeVisible();
    await expect(labels("desktop-light")).toHaveCount(0);
  });

  // The head, the tree, and the pill follow the frame picker through CSS
  // alone, which does not depend on the delivery, so Serve alone checks
  // them.
  if (!builtCatalogueDelivery())
    test("mobile: the Layers head names the picked frame, and a pick of another frame clears a selection", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const picker = page.getByRole("combobox", { name: "Frame" });
      const head = page
        .getByRole("region", { name: "Layers", exact: true })
        .getByRole("heading");
      const named = (label: string) => head.getByText(label, { exact: true });
      // While nothing is selected, the head names the picked frame.
      await page.goto(design("design/canvas/layers/default", "mobile"));
      await expect(named("Mobile · Light")).toBeVisible();
      await picker.selectOption("desktop-light");
      await expect(stageFrame(page, "desktop-light")).toBeVisible();
      await expect(named("Desktop · Light")).toBeVisible();
      await expect(named("Mobile · Light")).toBeHidden();
      // In the open Inspect sheet, a pick of another frame clears the
      // selection: the tree lists the picked frame's page, and Selection
      // holds its hint.
      await page.goto(design("design/canvas/layers/sheet", "mobile"));
      const selected = page.locator(".mbk-layer[data-layer-marked]");
      const hint = page.getByText("Click an element on a frame to inspect it.");
      await expect(named("Mobile · Light")).toBeVisible();
      await expect(selected.locator("visible=true")).toHaveCount(1);
      await expect(hint).toBeHidden();
      await picker.selectOption("desktop-light");
      await expect(named("Desktop · Light")).toBeVisible();
      await expect(selected.locator("visible=true")).toHaveCount(0);
      await expect(hint).toBeVisible();
      // With the sheet closed, the pill that names the selection hides, and
      // it shows again once the picker shows the selection's frame.
      await page.goto(design("design/canvas/layers/element", "mobile"));
      const pill = page.locator(".cv-pill");
      await expect(pill).toBeVisible();
      await picker.selectOption("desktop-light");
      await expect(pill).toBeHidden();
      await picker.selectOption("mobile-light");
      await expect(pill).toBeVisible();
    });

  test("mobile: the Frames filter hides the picked Canvas frame that it turns off", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [entry, picked, toggles] of [
      ["design/canvas/inspect/unchanged", "mobile-light", ["light", "mobile"]],
      [
        "design/canvas/stage/component-set/disabled",
        "disabled-light",
        ["light"],
      ],
    ] as const)
      for (const toggle of toggles) {
        await page.goto(design(entry, "mobile"));
        await expect(stageFrame(page, picked)).toBeVisible();
        await framesToggle(page, toggle).uncheck();
        await expect(
          stageFrame(page, picked),
          `${entry} with ${toggle} turned off`,
        ).toBeHidden();
      }
  });

  test("desktop: the Frames filter keeps one row per scheme without a viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(design("design/canvas/overview", "desktop"));
    await framesToggle(page, "mobile").uncheck();
    await expect(stageFrame(page, "mobile-light")).toBeHidden();
    const light = (await stageFrame(page, "desktop-light").boundingBox())!;
    const dark = (await stageFrame(page, "desktop-dark").boundingBox())!;
    expect(dark.y).toBeGreaterThan(light.y + light.height);
    expect(dark.x).toBeCloseTo(light.x, 0);
  });

  // The veils follow the active frame and the Frames filter through CSS
  // alone, which does not depend on the delivery, so Serve alone checks them.
  if (!builtCatalogueDelivery())
    test("desktop: the Canvas frames other than the active one dim, and none dims while the Frames filter hides the active frame", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      /** The opacity of the veil over each frame's document, by frame. */
      const veils = () =>
        page
          .locator(".cv-frame[data-cv-frame]")
          .evaluateAll((frames) =>
            Object.fromEntries(
              frames.map((frame) => [
                frame.getAttribute("data-cv-frame"),
                getComputedStyle(
                  frame.querySelector(".cv-frame-clip")!,
                  "::after",
                ).opacity,
              ]),
            ),
          );
      /**
       * The veils of the Variant chosen mockup while its active frame,
       * Default · Light, shows: 40% over the Toolbar's Light frame, of the
       * canvas's own scheme, and 25% over each Dark frame.
       */
      const variantDimmed = {
        "toolbar-light": "0.4",
        "toolbar-dark": "0.25",
        "default-light": "0",
        "default-dark": "0.25",
      } as const;
      // The veil has the canvas colour; its opacity gives its strength.
      await page.goto(design("design/canvas/browse/variant", "desktop"));
      const colours = await page
        .locator(".cv-frame-clip")
        .first()
        .evaluate((clip) => ({
          canvas: getComputedStyle(
            clip.closest(".cv")!.querySelector(".cv-canvas")!,
          ).backgroundColor,
          veil: getComputedStyle(clip, "::after").backgroundColor,
        }));
      expect(colours.canvas).not.toBe("rgba(0, 0, 0, 0)");
      expect(colours.veil).toBe(colours.canvas);
      for (const [entry, toggle, before, after] of [
        // Default · Light is the active frame, and the Light toggle hides it.
        [
          "design/canvas/browse/variant",
          "light",
          variantDimmed,
          {
            "toolbar-light": "0",
            "toolbar-dark": "0",
            "default-light": "0",
            "default-dark": "0",
          },
        ],
        // Mobile · Light is the active frame, and the Mobile toggle hides it.
        [
          "design/canvas/browse/selection",
          "mobile",
          {
            "mobile-light": "0",
            "mobile-dark": "0.25",
            "desktop-light": "0.4",
            "desktop-dark": "0.25",
          },
          {
            "mobile-light": "0",
            "mobile-dark": "0",
            "desktop-light": "0",
            "desktop-dark": "0",
          },
        ],
        // The active frame stays shown, so every veil keeps its strength.
        ["design/canvas/browse/variant", "dark", variantDimmed, variantDimmed],
      ] as const) {
        await page.goto(design(entry, "desktop"));
        await expect
          .poll(veils, `${entry} before ${toggle} turns off`)
          .toEqual(before);
        await framesToggle(page, toggle).uncheck();
        await expect
          .poll(veils, `${entry} with ${toggle} turned off`)
          .toEqual(after);
      }
    });

  test("desktop: a Canvas selection's box model and redline follow the selected element's box", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [entry, selector] of [
      ["design/canvas/inspect/selection", ".mbk-shot-own-action"],
      ["design/canvas/inspect/selection/toolbar", ".mbk-shot-toolbar"],
    ] as const) {
      await page.goto(design(entry, "desktop"));
      const element = await stageFrame(page, "mobile-light")
        .locator(selector)
        .evaluate((node) => {
          const style = getComputedStyle(node);
          const px = (value: string) => parseFloat(value);
          const left = node.getBoundingClientRect().left;
          return {
            content: `${node.clientWidth - px(style.paddingLeft) - px(style.paddingRight)} × ${node.clientHeight - px(style.paddingTop) - px(style.paddingBottom)}`,
            borderEdge: left + px(style.borderLeftWidth),
            contentEdge:
              left + px(style.borderLeftWidth) + px(style.paddingLeft),
          };
        });
      await expect(page.locator(".cv-boxm-content"), entry).toHaveText(
        element.content,
      );
      const redline = (await page.locator(".cv-sel-pad").boundingBox())!;
      expect(redline.x, entry).toBeCloseTo(element.borderEdge, 0);
      expect(redline.x + redline.width, entry).toBeCloseTo(
        element.contentEdge,
        0,
      );
    }
  });
}
