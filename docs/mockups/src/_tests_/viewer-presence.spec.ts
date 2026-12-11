import { expect, test } from "@playwright/test";

import {
  listedMenuPath,
  peoplePath,
  personMenuPath,
} from "../screens/product/viewer/presence-destinations";

import { productRun } from "./product-runs";

/**
 * Where an open presence menu stands: under the control that opened it, with
 * the menu's end edge on the control's end edge. From 86rem the full bar
 * draws History's label, which moves the people's controls, so the check
 * runs on a full bar on each side of that width and on a compact bar. Where
 * the rows and the items lead, and which control a drawing draws open, is
 * checked in `viewer-presence.test.ts`. A row that leads nowhere keeps the
 * default cursor, so only a row that leads somewhere looks like a control.
 */

const { url } = productRun("desktop", "light");

/** A compact bar, a full bar with History's clock, and one with its label. */
const widths = [960, 1280, 1440] as const;

/** The narrowest full bar, the switch of `viewer-bar.css` at 16px a rem. */
const fullBar = 1022;

/**
 * Each menu drawing, with the control that the full bar draws open and the
 * name of its popover. The compact bar opens each under its one control.
 */
const menus = [
  { path: personMenuPath, full: { control: "Alex, Home · #1", menu: "Alex" } },
  { path: peoplePath, full: { control: "4 more people", menu: "People here" } },
  {
    path: listedMenuPath,
    full: { control: "4 more people", menu: "People here" },
  },
];
const compact = { control: "7 people here", menu: "People here" };

for (const width of widths)
  test(
    "each open presence menu stands under the control that opened it: " +
      String(width) +
      "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const { path, full } of menus) {
        const { control, menu } = width < fullBar ? compact : full;
        await page.goto(url(path));
        const trigger = page.getByRole("button", {
          name: control,
          exact: true,
          expanded: true,
        });
        // The named dialog sits inside the package's surface chrome, so the
        // chrome's box is the one that the placement lines up.
        const surface = page
          .getByRole("dialog", { name: menu, exact: true })
          .locator("xpath=..");
        await expect(trigger).toBeVisible();
        await expect(surface).toBeVisible();
        // How far the menu's top stands below the control's bottom edge, and
        // how far its end edge stands from the control's end edge, in px.
        const gaps = async () => {
          const anchor = await trigger.boundingBox();
          const popover = await surface.boundingBox();
          return anchor && popover
            ? {
                below: popover.y - (anchor.y + anchor.height),
                end: Math.abs(
                  popover.x + popover.width - (anchor.x + anchor.width),
                ),
              }
            : { below: -Infinity, end: Infinity };
        };
        const message = path + " at " + String(width) + "px";
        await expect
          .poll(async () => (await gaps()).below, { message })
          .toBeGreaterThan(0);
        await expect
          .poll(async () => (await gaps()).end, { message })
          .toBeLessThan(2);
      }
    },
  );

test("a drawn row that leads nowhere keeps the default cursor, and a row that leads somewhere the pointer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Priya Shah's row opens the list, and Jordan Lee's Follow ends his menu:
  // no drawing shows either outcome. Jordan Lee's row and his Go to lead to
  // drawings.
  for (const { path, plain, linked } of [
    { path: peoplePath, plain: "Priya Shah", linked: "Jordan Lee" },
    { path: listedMenuPath, plain: "Follow", linked: "Go to" },
  ]) {
    await page.goto(url(path));
    const menu = page.getByRole("dialog", { name: "People here", exact: true });
    await expect(menu.getByText(plain, { exact: true }), path).toHaveCSS(
      "cursor",
      "default",
    );
    await expect(menu.getByRole("menuitem", { name: linked }), path).toHaveCSS(
      "cursor",
      "pointer",
    );
  }
});
