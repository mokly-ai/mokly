import type { Locator, Page } from "@playwright/test";

import { projectName } from "../../screens/account/project-name";
import { installedRepository } from "../database-fixture";
import { expect, open, test } from "../harness";
import { taggedLayoutFixture } from "../viewer/layout-fixture";
import { expectReadableBar } from "../viewer/layout-geometry";
import { publishedProject, publishedViewerReady } from "../viewer/support";
import {
  macAgent,
  openWidestCentre,
  switchWidth,
  switchWidthWithPlus,
  widestPull,
} from "../viewer/widest-centre";

import { clearMacWindow, emulateMacWindow, partsUnderButtons } from "./regions";
import type { WindowEdge } from "./regions";

/**
 * How a variable label sits in its control: on one line, and cut with an
 * ellipsis when it does not fit. The text that the control draws is the
 * element with `dir="auto"`.
 */
function labelFit(control: Locator): Promise<string> {
  return control.evaluate((element) => {
    const label = element.querySelector<HTMLElement>("[dir=auto]");
    if (label === null) return "no label";
    const style = getComputedStyle(label);
    const height = label.getBoundingClientRect().height;
    if (height > Number.parseFloat(style.lineHeight) + 1) return "wraps";
    if (label.scrollWidth <= label.clientWidth) return "fits";
    return style.textOverflow === "ellipsis" ? "cut with an ellipsis" : "cut";
  });
}

test("at the switch width, the full bar keeps its controls apart beside the window buttons", async ({
  page,
}) => {
  const tagged = taggedLayoutFixture();
  try {
    // A long workspace name and address, so the variable labels must be cut.
    const made = await publishedProject(
      page,
      "mac-window-switch-width-with-a-long-workspace-name",
      { branch: "main", fixture: tagged.path },
    );
    await open(page, made.publicationPath + "?catalogueScreen=start");
    await publishedViewerReady(page);
    const viewer = page.locator("[data-mokly-shell]");
    const project = viewer.getByTestId("viewer-project");
    const account = viewer.getByTestId("viewer-account");
    const publication = viewer.getByTestId("viewer-publication");

    // The switch is where this test puts the bar: one pixel less draws the
    // compact bar.
    await page.setViewportSize({ width: switchWidth - 1, height: 900 });
    await expect(viewer.getByTestId("viewer-more")).toBeVisible();
    await page.setViewportSize({ width: switchWidth, height: 900 });
    await expect(viewer.getByTestId("viewer-history")).toBeVisible();
    await expect(project).toHaveAccessibleName(
      `${made.workspaceName} / ${projectName(installedRepository)}`,
    );
    await expect(account).toHaveAccessibleName(made.email);

    // The buttons take the start of the bar, or its end in a right-to-left
    // locale, so one slot or the other has less room.
    for (const edge of ["start", "end"] as const) {
      await emulateMacWindow(page, edge);
      const slot = page.locator(
        edge === "start" ? ".fo-package-slot-start" : ".fo-package-slot-end",
      );
      await expect
        .poll(() => partsUnderButtons(slot, edge), `clear at the ${edge}`)
        .toEqual([]);
      await expectReadableBar(viewer);
      for (const [label, control, fit] of [
        ["the project", project, "cut with an ellipsis"],
        ["the address", account, "cut with an ellipsis"],
        ["the branch", publication, "fits"],
      ] as const) {
        await expect
          .poll(() => labelFit(control), `${label}, buttons at the ${edge}`)
          .toBe(fit);
      }
      await clearMacWindow(page);
    }
  } finally {
    tagged.dispose();
  }
});

/** The parts of the centre that its slot cuts off at either side. */
function clippedCentre(viewer: Locator): Promise<string[]> {
  return viewer.locator(".fo-package-publication").evaluate((slot) => {
    const box = slot.getBoundingClientRect();
    return [...slot.querySelectorAll(".fo-top-slot > *")]
      .filter((part) => {
        const rect = part.getBoundingClientRect();
        return rect.left < box.left - 0.5 || rect.right > box.right + 0.5;
      })
      .map((part) => part.textContent?.trim() || part.className);
  });
}

/** Every control whole, beside the window's buttons at one edge or none. */
async function expectWholeBar(page: Page, viewer: Locator, edge?: WindowEdge) {
  if (edge) await emulateMacWindow(page, edge);
  const where = edge ? `buttons at the ${edge}` : "no window buttons";
  await expectReadableBar(viewer);
  await expect
    .poll(() => clippedCentre(viewer), `the centre is whole, ${where}`)
    .toEqual([]);
  if (edge) await clearMacWindow(page);
}

test.describe("on a Mac", () => {
  test.use({ userAgent: macAgent });

  test("at the switch width, the widest centre keeps every control whole beside the window buttons, and the squeezed pill keeps its whole name", async ({
    page,
  }) => {
    const { viewer, head } = await openWidestCentre(
      page,
      "switch-width-widest-mac",
    );
    await test.step("at the switch width, the widest centre keeps every control whole beside the window buttons", async () => {
      // The key cap draws its `⌘` as a glyph beside the `K`.
      await expect(viewer.locator(".mbk-search-hint")).toHaveText("K");
      for (const edge of ["start", "end"] as const)
        await expectWholeBar(page, viewer, edge);
    });

    await test.step("squeezed by the widest centre beside the window buttons, the pill keeps its whole name and tooltip", async () => {
      await emulateMacWindow(page, "start");
      const pill = viewer.locator(".fo-package-slot-center .fo-canvas-pill");
      // At a 1022px window the pill keeps its glyph and the start of its
      // reference: it cuts the reference, and it draws neither the state's
      // phrase nor the short SHA.
      await expect
        .poll(
          () =>
            pill
              .locator(".fo-canvas-pill-name")
              .evaluate((name) => name.scrollWidth > name.clientWidth),
          "the reference is cut",
        )
        .toBe(true);
      await expect(pill.locator(".fo-top-state-detail")).toBeHidden();
      await expect(pill.locator(".mono-value")).toBeHidden();
      // The tooltip and the Button's name still give the whole reference, the
      // state's phrase and the short SHA, in the order the full pill shows them.
      const whole = new RegExp(
        `^#${widestPull.number} ${widestPull.title}, ${widestPull.author} · ` +
          `Ready · [^,]+, ${head.slice(0, 7)}$`,
      );
      await expect(pill).toHaveAttribute("title", whole);
      await expect(
        viewer.getByTestId("viewer-publication"),
      ).toHaveAccessibleName(whole);
    });
  });
});

test.describe("on a Mac, for a reader who can start a branch", () => {
  test.use({ userAgent: macAgent });

  test("at the switch width that counts New branch's +, the widest centre keeps every control whole beside the window buttons, and one pixel less draws the compact bar", async ({
    page,
  }) => {
    const { viewer } = await openWidestCentre(page, "switch-width-plus-mac", {
      newBranch: true,
    });
    for (const edge of ["start", "end"] as const)
      await expectWholeBar(page, viewer, edge);
    await page.setViewportSize({ width: switchWidthWithPlus - 1, height: 900 });
    await expect(viewer.getByTestId("viewer-more")).toBeVisible();
    await expect(
      viewer.getByRole("button", { name: "New branch" }),
    ).toBeVisible();
  });
});

test("at the switch width, the widest centre keeps every control whole beside the wider Ctrl K search", async ({
  page,
}) => {
  const { viewer } = await openWidestCentre(page, "switch-width-widest-other");
  await expect(viewer.locator(".mbk-search-hint")).toHaveText("Ctrl K");
  await expectWholeBar(page, viewer);
});
