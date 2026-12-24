import { expect, type Locator } from "@playwright/test";

import { test } from "./browser_test.js";
import { changedFileCards } from "./comparison_evidence_cards.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

function measureCard(card: Locator) {
  return card.evaluate((element) => {
    const folder = element.querySelector(".mbk-evidence-file-folder");
    const name = element.querySelector(".mbk-evidence-file-name");
    const codeBlock = element.querySelector(".mbk-evidence-selectors");
    if (!folder || !name || !codeBlock)
      throw new Error("The card needs a file name, folder and selector list.");

    const bounds = element.getBoundingClientRect();
    const insideCard = ({ left, right }: DOMRect) =>
      left >= bounds.left && right <= bounds.right;

    const measureText = (text: Element) => {
      const range = document.createRange();
      range.selectNodeContents(text);
      const boxes = [...range.getClientRects()];
      const lineTops = [...new Set(boxes.map(({ top }) => top))];
      return {
        text: text.textContent ?? "",
        inside:
          insideCard(text.getBoundingClientRect()) && boxes.every(insideCard),
        lineCount: lineTops.length,
        lineTops,
      };
    };
    const measureParts = (text: Element) => {
      const parts = [...text.querySelectorAll(".mbk-evidence-part")].map(
        measureText,
      );
      return {
        text: text.textContent ?? "",
        lineCount: new Set(parts.flatMap((part) => part.lineTops)).size,
        parts,
      };
    };
    const measureLineStarts = (code: Element) => {
      const leftByTop = new Map<number, number>();
      const range = document.createRange();
      // Measure the text because inline boxes can have different tops.
      const texts = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
      for (let text = texts.nextNode(); text; text = texts.nextNode()) {
        range.selectNodeContents(text);
        for (const { top, left, width } of range.getClientRects()) {
          if (width > 0)
            leftByTop.set(top, Math.min(leftByTop.get(top) ?? left, left));
        }
      }
      return [...leftByTop]
        .sort(([topA], [topB]) => topA - topB)
        .map(([, left]) => left);
    };

    return {
      folder: measureParts(folder),
      name: measureText(name),
      selectors: [...codeBlock.querySelectorAll("code")].map((code) => ({
        ...measureParts(code),
        lineStarts: measureLineStarts(code),
      })),
      codeBlockInside: insideCard(codeBlock.getBoundingClientRect()),
      codeBlockOverflow: codeBlock.scrollWidth - codeBlock.clientWidth,
    };
  });
}

test("a narrow comparison file card wraps at part boundaries and keeps long text inside", async ({
  page,
}) => {
  await renderWithShellStyles(
    page,
    new URL("./comparison_evidence_wrap_entry.tsx", import.meta.url),
  );
  const card = changedFileCards(page.locator("[data-workspace-evidence]"));
  await expect(card).toHaveAttribute("open", "");
  await expect(
    card.getByText("Changed styles that apply to this screen:"),
  ).toBeVisible();

  const layout = await measureCard(card);
  expect(layout.selectors.map((selector) => selector.text)).toEqual([
    ".fo-package-slot-center:not(.fo-package-slot-compact)",
    ".fo-package-grid > .fo-package-slot:first-child",
    ".workspaceMemberRowAvatarPendingInvitationStateWithAnUnusuallyLongClassName",
  ]);
  expect(layout.name.text).toBe(
    "comparisonevidencecardwithaverylongstylesheetfilename.css",
  );

  const textOutsideCard = [
    layout.name,
    ...layout.folder.parts,
    ...layout.selectors.flatMap((selector) => selector.parts),
  ]
    .filter((part) => !part.inside)
    .map((part) => part.text);
  expect(textOutsideCard, "text outside the card").toEqual([]);
  expect(layout.codeBlockInside, "code block inside the card").toBe(true);
  expect(layout.codeBlockOverflow, "horizontal code block overflow").toBe(0);

  expect(layout.folder.lineCount, "folder wraps").toBeGreaterThan(1);
  expect(
    layout.folder.parts,
    "folder parts stay on one line each",
  ).toMatchObject([
    { text: "sample-layout-library/", lineCount: 1 },
    { text: "ui-component-styles/", lineCount: 1 },
    { text: "catalogue-view-samples/", lineCount: 1 },
  ]);

  for (const selector of layout.selectors)
    expect(selector.lineCount, selector.text).toBeGreaterThan(1);
  expect(
    layout.selectors.map((selector) => selector.parts),
    "selector parts that fit stay on one line each",
  ).toMatchObject([
    [
      { text: ".fo-package-slot-center", lineCount: 1 },
      { text: ":not(", lineCount: 1 },
      { text: ".fo-package-slot-compact)", lineCount: 1 },
    ],
    [
      { text: ".fo-package-grid", lineCount: 1 },
      { text: ">", lineCount: 1 },
      { text: ".fo-package-slot", lineCount: 1 },
      { text: ":first-child", lineCount: 1 },
    ],
    [
      {
        text: ".workspaceMemberRowAvatarPendingInvitationStateWithAnUnusuallyLongClassName",
      },
    ],
  ]);
  expect(layout.name.lineCount, "file name wraps").toBeGreaterThan(1);

  for (const selector of layout.selectors) {
    const [firstLine, ...continuations] = selector.lineStarts;
    expect(
      continuations.length,
      `${selector.text} has continuation lines`,
    ).toBeGreaterThan(0);
    for (const [index, left] of continuations.entries())
      expect(
        left,
        `${selector.text} line ${index + 2} has a hanging indent`,
      ).toBeGreaterThan(firstLine! + 2);
  }
});

test("the props before and after a change wrap inside the narrow panel, without the frame of a host's pre rule", async ({
  page,
}) => {
  await renderWithShellStyles(
    page,
    new URL("./comparison_evidence_wrap_entry.tsx", import.meta.url),
  );
  await page.addStyleTag({
    content: "pre { border: 4px solid red; overflow: auto; }",
  });
  const evidence = page.locator("[data-workspace-evidence]");
  const values = await evidence.locator("pre").evaluateAll((blocks) =>
    blocks.map((block) => {
      const panel = block.parentElement!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(block);
      const lines = [...text.getClientRects()];
      return {
        border: getComputedStyle(block).borderTopWidth,
        inside: lines.every(
          ({ left, right }) => left >= panel.left && right <= panel.right,
        ),
        wraps: new Set(lines.map(({ top }) => top)).size > 1,
      };
    }),
  );
  // The pair of an instance, then the pair of the saved props: the current
  // props of each are wider than the panel, with and without spaces.
  expect(values).toEqual([
    { border: "0px", inside: true, wraps: false },
    { border: "0px", inside: true, wraps: true },
    { border: "0px", inside: true, wraps: false },
    { border: "0px", inside: true, wraps: true },
  ]);
});
