import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

for (const [viewport, size] of [
  ["desktop", { width: 1440, height: 1000 }],
  ["mobile", { width: 390, height: 844 }],
] as const) {
  for (const [scheme, surface] of [
    ["light", "rgb(255, 255, 255)"],
    ["dark", "rgb(18, 21, 20)"],
  ] as const) {
    test(`${viewport} ${scheme}: stacked versions share one viewport and keep their own surface`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await renderWithShellStyles(
        page,
        new URL("./comparison_panes_entry.tsx", import.meta.url),
      );
      for (const mode of ["overlay", "difference"] as const) {
        for (const name of ["Screen", "Moved screen", "Action"]) {
          const group = page.getByRole("group", {
            name: `${scheme} ${mode} ${name}`,
            exact: true,
          });
          const frameDocument = group.locator(".mbk-canvas-frame-document");
          const comparison = frameDocument.locator(".mbk-frame-compare");
          await expect(comparison).toHaveCount(1);
          await expect(comparison).toHaveAttribute("data-compare-mode", mode);
          const viewportBox = comparison.locator(".mb-viewport");
          await expect(viewportBox).toHaveCount(1);
          const stack = viewportBox.locator(".mb-viewport-box");
          await expect(stack).toHaveCount(1);
          await expect(stack).toHaveCSS("isolation", "isolate");
          const layers = stack.locator(":scope > .mb-pane");
          await expect(layers).toHaveClass([
            /\bmb-pane--before\b/u,
            /\bmb-pane--after\b/u,
          ]);
          const before = layers.nth(0);
          const after = layers.nth(1);
          await expect(before.locator('[data-subject="previous"]')).toHaveCount(
            name === "Action" ? 1 : 0,
          );
          await expect(after.locator('[data-subject="previous"]')).toHaveCount(
            0,
          );
          await expect(after.locator('[data-subject="current"]')).toHaveCount(
            name === "Action" ? 1 : 0,
          );
          for (const layer of [before, after]) {
            await expect(layer.locator(".mb-pane-doc")).toHaveCount(1);
            await expect(layer.locator(".comparison-subject")).toHaveCount(1);
            await expect(layer.locator(".mb-viewport")).toHaveCount(0);
            await expect(layer.locator(".mb-pane-doc")).toHaveCSS(
              "background-color",
              surface,
            );
          }
          await expect(
            comparison.locator(
              ".mb-pane-label, .mb-pane-missing, .browser-frame, .phone-frame",
            ),
          ).toHaveCount(0);
          const rect = (await viewportBox.boundingBox())!;
          const inner = (await frameDocument.boundingBox())!;
          expect(await after.boundingBox()).toEqual(await before.boundingBox());
          expect(inner.width).toBeCloseTo(name === "Screen" ? 480 : 320, 1);
          expect(inner.height).toBeCloseTo(name === "Screen" ? 280 : 180, 1);
          expect(rect).toEqual(inner);
          for (const document of await stack.locator(".mb-pane-doc").all())
            expect(
              (await document.boundingBox())!.height,
            ).toBeGreaterThanOrEqual(rect.height - 1);
          expect(
            await viewportBox.evaluate((node) => [
              node.scrollHeight - node.clientHeight,
              node.scrollTop,
            ]),
          ).toEqual([0, 0]);
          await expect(before).toHaveCSS("mix-blend-mode", "normal");
          await expect(before).toHaveCSS("opacity", "1");
          await expect(after).toHaveCSS(
            "mix-blend-mode",
            mode === "difference" ? "difference" : "normal",
          );
          await expect(after).toHaveCSS(
            "opacity",
            mode === "overlay" ? "0.5" : "1",
          );
          expect(
            await viewportBox.evaluate((node) => {
              const blended: string[] = [];
              for (
                let ancestor: Element | null = node;
                ancestor;
                ancestor = ancestor.parentElement
              ) {
                const style = getComputedStyle(ancestor);
                if (style.mixBlendMode !== "normal" || style.opacity !== "1")
                  blended.push(ancestor.className);
              }
              return blended;
            }),
          ).toEqual([]);
          if (name === "Action") {
            const beforeButton = (await before
              .getByRole("button", { name: "Continue" })
              .boundingBox())!;
            const afterButton = (await after
              .getByRole("button", { name: "View details" })
              .boundingBox())!;
            expect(Math.abs(beforeButton.x - afterButton.x)).toBeLessThan(0.5);
            expect(Math.abs(beforeButton.y - afterButton.y)).toBeLessThan(0.5);
            expect(beforeButton.x - rect.x).toBeCloseTo(24, 0);
            expect(beforeButton.y - rect.y).toBeCloseTo(24, 0);
          }
        }
      }
      for (const mode of [
        "overlay Screen",
        "difference Screen",
        "side by side",
        "swipe",
      ]) {
        const headings = await page
          .getByRole("group", { name: `${scheme} ${mode}`, exact: true })
          .getByRole("heading")
          .evaluateAll((nodes) =>
            nodes.map((heading) => [
              getComputedStyle(heading).color,
              getComputedStyle(heading.closest(".comparison-subject")!).color,
            ]),
          );
        expect(headings.length, mode).toBeGreaterThan(0);
        for (const [heading, subject] of headings)
          expect(heading, mode).toBe(subject);
      }
    });
  }
}
