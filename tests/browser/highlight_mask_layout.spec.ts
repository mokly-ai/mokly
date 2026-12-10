import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

test.use({ colorScheme: "light" });

for (const width of [1440, 390]) {
  test(`${width}px: the shipped mask matches scaled boxes without dimming their ancestors`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await renderWithShellStyles(
      page,
      new URL("./highlight_mask_layout_entry.tsx", import.meta.url),
    );
    const frames = page.locator(".mask-demo");
    await expect(frames).toHaveCount(4);
    for (const scale of [0.38, 0.42, 0.72, 1]) {
      const frame = page.getByRole("region", {
        name: `Frame at ${scale}`,
        exact: true,
      });
      const labels = frame.locator(".mbk-highlight-label:visible");
      await expect(labels).toHaveText(
        scale < 0.6 ? [] : ["Action · primary", "Action · secondary"],
      );
      await expect(frame.locator(".mbk-highlight-scrim")).toHaveCSS(
        "fill",
        "rgba(244, 246, 244, 0.72)",
      );
      const facts = await frame.evaluate((node) => {
        const cutouts = [
          ...node.querySelectorAll<SVGGraphicsElement>(".mbk-highlight-cutout"),
        ].map((shape) => {
          const box = shape.getBBox();
          const matrix = shape.getScreenCTM()!;
          const start = new DOMPoint(box.x, box.y).matrixTransform(matrix);
          const end = new DOMPoint(
            box.x + box.width,
            box.y + box.height,
          ).matrixTransform(matrix);
          return [start.x, start.y, end.x - start.x, end.y - start.y];
        });
        const subjects = [...node.querySelectorAll(".mask-subject")];
        const instances = subjects.map((element) => {
          const bounds = element.getBoundingClientRect();
          return [bounds.x, bounds.y, bounds.width, bounds.height];
        });
        const dimmed: string[] = [];
        for (const subject of subjects)
          for (
            let ancestor: Element | null = subject;
            ancestor;
            ancestor = ancestor.parentElement
          ) {
            const opacity = getComputedStyle(ancestor).opacity;
            if (opacity !== "1") dimmed.push(opacity);
          }
        return { cutouts, instances, dimmed };
      });
      expect(facts.cutouts).toHaveLength(2);
      expect(facts.instances).toHaveLength(2);
      facts.instances.forEach((bounds, index) =>
        bounds.forEach((value, coordinate) =>
          expect(facts.cutouts[index]![coordinate]).toBeCloseTo(value, 0),
        ),
      );
      expect(facts.dimmed).toEqual([]);
      const outlines = frame.locator(".mbk-highlight-outline");
      await expect(outlines).toHaveCount(2);
      for (let index = 0; index < (await labels.count()); index++) {
        const outline = await outlines
          .nth(index)
          .evaluate((shape: SVGGraphicsElement) => {
            const bounds = shape.getBoundingClientRect();
            const scale = shape.getScreenCTM()!.a;
            const stroke = parseFloat(getComputedStyle(shape).strokeWidth);
            const edge = (stroke / 2) * scale;
            return { left: bounds.left - edge, top: bounds.top - edge };
          });
        const label = await labels.nth(index).evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            bottom: bounds.bottom,
            left: bounds.left,
            radii: [
              style.borderBottomLeftRadius,
              style.borderBottomRightRadius,
            ],
          };
        });
        expect(label.bottom).toBeLessThanOrEqual(outline.top);
        expect(label.left).toBeGreaterThanOrEqual(outline.left);
        expect(label.radii.every((radius) => parseFloat(radius) > 0)).toBe(
          true,
        );
      }
    }
  });
}
