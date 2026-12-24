import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { attachedFiles, attachmentCopy } from "../fixtures/agent-attachments";
import { referenceHistory } from "../fixtures/build-history";
import { sample } from "../fixtures/product";
import { publicationLink } from "../fixtures/publication-screens";

import { screenFile } from "./catalogue-paths";
import {
  expectPhoneSwitcher,
  expectSwitcherKeyboardCues,
  expectSwitcherReferences,
  expectSwitcherWithoutRows,
  switcherSearch,
} from "./viewer-switcher-checks";

/**
 * The four panels the viewer's slots open over the stage: the switcher, the
 * history, Share and the projects panel, and where each of their rows leads.
 * Last, the touch targets of the Agent tab's attachment chips on a phone.
 */

/**
 * The link Share copies in each viewport, the branch at no commit: to
 * Home, the screen the reader is on, and to the whole catalogue of a
 * current-only publication. The
 * address names the document's single viewport and leaves out the reader's
 * own scheme. Home has a view in both schemes, so no link needs the light
 * fallback's scheme.
 */
const shareQueries = {
  desktop: {
    screen: publicationLink({ screen: "home", viewport: "desktop" }),
    catalogue: publicationLink({ viewport: "desktop" }),
  },
  mobile: {
    screen: publicationLink({ screen: "home", viewport: "mobile" }),
    catalogue: publicationLink({ viewport: "mobile" }),
  },
} as const;

for (const viewport of ["desktop", "mobile"] as const)
  for (const scheme of ["light", "dark"] as const) {
    const url = (screen: string, state?: string) =>
      pathToFileURL(
        screenFile(
          "app/viewer/" + screen + (state ? "/" + state : ""),
          viewport,
          scheme,
        ),
      ).href;
    const label = viewport + " " + scheme;
    const size = {
      width: viewport === "mobile" ? 390 : 1440,
      height: viewport === "mobile" ? 844 : 900,
    };

    test(
      "the switcher groups references by kind: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/switcher"));
        await expectSwitcherReferences(page);
        await page.goto(url("menus/switcher", "empty"));
        await expect(switcherSearch(page)).toHaveValue("settings");
        await expect(
          page.getByRole("heading", {
            name: "No branch or pull request matches",
          }),
        ).toBeVisible();
      },
    );

    test("switcher keyboard cues: " + label, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(url("menus/switcher"));
      if (viewport === "mobile") return expectPhoneSwitcher(page);
      await expectSwitcherKeyboardCues(page);
    });

    for (const state of ["empty", "loading", "error", "no-branches"] as const)
      test(`switcher keys in ${state}: ${label}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/switcher", state));
        if (viewport === "mobile") return expectPhoneSwitcher(page);
        const searchable = state === "empty" || state === "no-branches";
        await expectSwitcherWithoutRows(page, searchable);
      });

    test(
      "history keeps the current publication in place: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/history"));
        const rows = page.locator(".content-list-row");
        await expect(rows).toHaveCount(referenceHistory.length);
        await expect(
          rows.filter({ hasText: "Current publication" }).getByRole("link"),
        ).toHaveCount(1);
        // Builds sit among the publications and open their own details. A
        // failed publication opens the branch at its commit.
        const details = async (text: string) =>
          rows
            .filter({ hasText: text })
            .getByRole("link")
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute("data-mokly-link")),
            );
        expect(await details("Publishing now")).toEqual([
          "app/viewer/branch/build",
        ]);
        expect((await details("Unable to publish")).sort()).toEqual([
          "app/viewer/branch/build/failed",
          "app/viewer/branch/live/commit",
        ]);
        await expect(
          rows.filter({ hasText: referenceHistory[3].time }).getByRole("link"),
        ).toHaveCount(1);
      },
    );

    test(
      "share offers and links the screens of the document's view: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/share"));
        const link = page.getByRole("textbox", { name: "Link" });
        await expect(link).toHaveValue(shareQueries[viewport].screen);
        // Every screen has a light view in both viewports, so under Dark the
        // light-only Pricing and Checkout stay on offer through the light
        // fallback, and Home, the screen the reader is on, stays selected.
        const choices = page
          .getByRole("list", { name: "Screens in this publication" })
          .getByRole("listitem");
        await expect(choices).toHaveCount(5);
        for (const title of [
          "Whole catalogue",
          "Home",
          "Pricing",
          "Checkout",
          "Account",
        ])
          await expect(
            choices.getByText(title, { exact: true }),
            title,
          ).toHaveCount(1);
        // `listScreens` orders screens by current path in bytewise ascending
        // order, and Share offers them in that order after Whole catalogue.
        await expect(choices).toHaveText([
          /^Whole catalogue/,
          /^Account/,
          /^Checkout/,
          /^Home/,
          /^Pricing/,
        ]);
        await expect(choices.filter({ hasText: "Selected" })).toHaveText([
          /^Home/,
        ]);
        // Each other row is one control named by its screen, with no
        // trailing Select, and the selected row is none.
        await expect(choices.getByRole("link")).toHaveText([
          /^Whole catalogue/,
          /^Account/,
          /^Checkout/,
          /^Pricing/,
        ]);
        await expect(choices.getByText("Select", { exact: true })).toHaveCount(
          0,
        );
        await expect(
          page.getByText("Project members can open this link."),
        ).toBeVisible();
        await expect(page.getByTestId("firna-button-primary")).toHaveText(
          "Copy link",
        );
        await expect(
          page.getByText(sample.visibility, { exact: true }),
        ).toBeVisible();
        // A current-only publication offers no screen, so its link names the
        // whole catalogue in the same view.
        await page.goto(url("menus/share", "catalogue"));
        await expect(link).toHaveValue(shareQueries[viewport].catalogue);
      },
    );

    test(
      "the projects panel offers every workspace: " + label,
      async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto(url("menus/projects"));
        const dialog = page.getByRole("dialog");
        await expect(
          page.getByRole("heading", { level: 1, name: "Projects" }),
        ).toBeVisible();
        await expect(
          dialog.getByText(sample.workspace, { exact: true }).first(),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Create project" }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Create workspace" }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", { name: "Workspace settings" }).first(),
        ).toBeVisible();
        await expect(
          page.getByRole("textbox", { name: "Find a project" }),
        ).toBeEnabled();
        // The keys start on the reader's own project, and a phone has none.
        const pointer = viewport === "desktop";
        await expect(
          page.getByRole("listitem").filter({ hasText: "Current" }),
        ).toHaveCSS("outline-style", pointer ? "solid" : "none");
        await expect(page.locator(".fo-panel-keys")).toHaveCount(
          pointer ? 1 : 0,
        );
        await page.getByRole("link", { name: "Close", exact: true }).click();
        await expect(page.locator("[data-mkc-screen]")).toHaveAttribute(
          "data-mkc-screen",
          "app/viewer/branch",
        );
      },
    );
  }

/** The box of a rendered element, which the test needs to measure. */
async function measured(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("the element is not rendered");
  return box;
}

// Catches a chip control or an opening chip below the 44px touch target of a
// phone, and two chip controls whose targets overlap.
test("the attachment chips keep the 44px touch target on a phone", async ({
  page,
}) => {
  const phone = (id: string) =>
    pathToFileURL(screenFile("app/viewer/branch/agent/" + id, "mobile")).href;
  const { log, shot } = attachedFiles;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(phone("attachments/failed"));
  const [retry, remove] = await Promise.all(
    [attachmentCopy.retry(log.name), attachmentCopy.remove(log.name)].map(
      (name) => measured(page.getByRole("button", { name, exact: true })),
    ),
  );
  for (const control of [retry, remove]) {
    expect(control.width).toBeGreaterThanOrEqual(44);
    expect(control.height).toBeGreaterThanOrEqual(44);
  }
  expect(retry.x + retry.width).toBeLessThanOrEqual(remove.x);
  await page.goto(phone("attached"));
  const chip = await measured(page.getByRole("link", { name: shot.name }));
  expect(chip.height).toBeGreaterThanOrEqual(44);
});
