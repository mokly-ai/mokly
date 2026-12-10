/**
 * The source line of Inspect's Selection section in the right panel, at the
 * panel's two widths: a path wider than the line breaks only between its
 * folders and its file name, so a hyphen in a name is no break, and a file
 * name wider than the line breaks inside itself and stays in the panel. The
 * frame label of each section head never breaks inside: beside a chip too
 * wide for both, it moves whole to the next line at the head's right edge.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

/** The right panel's width at a viewport wider and narrower than its step. */
const WIDTHS = [
  { panel: 312, viewport: 1280 },
  { panel: 284, viewport: 1100 },
] as const;

/** Each source line: its text, its count of lines, and each path part. */
function measureSourceLines(panel: Locator) {
  return panel.evaluate((element) => {
    const panelBounds = element.getBoundingClientRect();
    return [...element.querySelectorAll(".mbk-inspect-source")].map((line) => {
      const bounds = line.getBoundingClientRect();
      const inside = ({ left, right }: DOMRect) =>
        left >= bounds.left &&
        right <= bounds.right &&
        left >= panelBounds.left &&
        right <= panelBounds.right;
      const parts = [...line.querySelectorAll(".mbk-inspect-source-part")].map(
        (part) => {
          const range = document.createRange();
          range.selectNodeContents(part);
          const boxes = [...range.getClientRects()];
          const lineTops = [
            ...new Set(boxes.map(({ top }) => Math.round(top))),
          ];
          return {
            text: part.textContent ?? "",
            inside: boxes.every(inside),
            lineCount: lineTops.length,
            lineTops,
          };
        },
      );
      return {
        text: line.textContent ?? "",
        lineCount: new Set(parts.flatMap((part) => part.lineTops)).size,
        parts,
      };
    });
  });
}

/**
 * Each section head's count, such as the frame label `Desktop · Light`: its
 * text, its count of lines, whether it stays in the panel, and its distance
 * from the head's right edge.
 */
function measureHeadCounts(panel: Locator) {
  return panel.evaluate((element) => {
    const panelBounds = element.getBoundingClientRect();
    return [...element.querySelectorAll(".mbk-inspect-section-head")].map(
      (head) => {
        const count = head.querySelector(".mbk-inspect-count");
        if (!count) throw new Error("Each Selection head needs its count.");
        const range = document.createRange();
        range.selectNodeContents(count);
        const tops = [...range.getClientRects()]
          .filter(({ width }) => width > 0)
          .map(({ top }) => Math.round(top));
        const bounds = count.getBoundingClientRect();
        return {
          text: count.textContent ?? "",
          lineCount: new Set(tops).size,
          inside:
            bounds.left >= panelBounds.left &&
            bounds.right <= panelBounds.right,
          rightGap: Math.round(
            head.getBoundingClientRect().right - bounds.right,
          ),
        };
      },
    );
  });
}

/** The right panel at a viewport that gives it `width`. */
async function renderPanel(page: Page, viewport: number, width: number) {
  await page.setViewportSize({ width: viewport, height: 900 });
  await renderWithShellStyles(
    page,
    new URL("./inspect_source_wrap_entry.tsx", import.meta.url),
  );
  const panel = page.getByRole("region", { name: "Inspect", exact: true });
  expect(await panel.boundingBox()).toMatchObject({ width });
  return panel;
}

for (const { panel: width, viewport } of WIDTHS) {
  test(`in the ${width}px right panel a source line breaks between whole folder and file names and keeps a wider name inside`, async ({
    page,
  }) => {
    const panel = await renderPanel(page, viewport, width);

    const [long, hyphen, wide] = await measureSourceLines(panel);
    expect([long?.text, hyphen?.text, wide?.text]).toEqual([
      "examples/basic/specs/design/library/navigation/catalogue.mokly.tsx",
      "Action at src/components/toolbar/toolbar-action.tsx:27",
      "src/screens/welcomescreenwithafilenamewiderthanthepanel.mokly.tsx:112",
    ]);
    const outside = [long, hyphen, wide]
      .flatMap((line) => line?.parts ?? [])
      .filter((part) => !part.inside)
      .map((part) => part.text);
    expect(outside, "path parts outside the line").toEqual([]);

    for (const line of [long, hyphen, wide])
      expect(line?.lineCount, line?.text).toBeGreaterThan(1);
    expect(long?.parts, "each part of a long path on one line").toMatchObject([
      { text: "examples/", lineCount: 1 },
      { text: "basic/", lineCount: 1 },
      { text: "specs/", lineCount: 1 },
      { text: "design/", lineCount: 1 },
      { text: "library/", lineCount: 1 },
      { text: "navigation/", lineCount: 1 },
      { text: "catalogue.mokly.tsx", lineCount: 1 },
    ]);
    expect(hyphen?.parts, "a name with a hyphen on one line").toMatchObject([
      { text: "src/", lineCount: 1 },
      { text: "components/", lineCount: 1 },
      { text: "toolbar/", lineCount: 1 },
      { text: "toolbar-action.tsx:27", lineCount: 1 },
    ]);
    const [screens, name] = wide?.parts.slice(1) ?? [];
    expect(screens).toMatchObject({ text: "screens/", lineCount: 1 });
    expect(name?.text).toBe(
      "welcomescreenwithafilenamewiderthanthepanel.mokly.tsx:112",
    );
    expect(name?.lineCount, "a name wider than the line wraps").toBeGreaterThan(
      1,
    );
  });

  test(`in the ${width}px right panel the frame label of a selection head stays whole at the right edge`, async ({
    page,
  }) => {
    const panel = await renderPanel(page, viewport, width);
    const label = {
      text: "Desktop · Light",
      lineCount: 1,
      inside: true,
      rightGap: 0,
    };
    expect(await measureHeadCounts(panel)).toEqual([label, label, label]);
  });
}
