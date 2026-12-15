import { expect, type Locator } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

function measureText(row: Locator, label: string) {
  return row.evaluate((element, nameText) => {
    const popover = element.closest(".mbk-avatar-menu");
    const place = element.querySelector(".mbk-avatar-menu-place");
    const name = [...element.querySelectorAll("span")].find(
      (candidate) => candidate.textContent === nameText,
    );
    if (!popover || !place || !name)
      throw new Error("Expected a popover with a name and a place.");
    const bounds = popover.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    const placeBox = place.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(place);
    const boxes = [...range.getClientRects()];
    return {
      width: bounds.width,
      nameWidth: nameBox.width,
      placeInside: boxes.every(
        ({ left, right }) => left >= bounds.left && right <= bounds.right,
      ),
      lines: boxes.length,
      wrapsBelowName: placeBox.top >= nameBox.bottom,
      endInset: element.getBoundingClientRect().right - placeBox.right,
    };
  }, label);
}

test("a long place wraps beneath the name inside both presence popovers", async ({
  page,
}) => {
  await renderWithShellStyles(
    page,
    new URL("./avatar_menu_wrap_entry.tsx", import.meta.url),
  );
  await page.getByRole("button", { name: "2 more people" }).click();
  const longRow = page.getByRole("menuitem", { name: /^Maya Chen,/u });
  const shortRow = page.getByRole("menuitem", { name: "Noor, Home" });
  const long = await measureText(longRow, "Maya Chen");
  expect(long.nameWidth).toBeGreaterThan(0);
  expect(long).toMatchObject({
    width: 320,
    placeInside: true,
    wrapsBelowName: true,
  });
  expect(long.lines).toBeGreaterThan(1);
  expect(await measureText(shortRow, "Noor")).toMatchObject({
    placeInside: true,
    wrapsBelowName: false,
    lines: 1,
    endInset: 10,
  });

  await longRow.click();
  const identity = page.locator(".mbk-avatar-menu-head");
  const header = await measureText(identity, "Maya Chen");
  expect(header.nameWidth).toBeGreaterThan(0);
  expect(header).toMatchObject({
    width: 320,
    placeInside: true,
    wrapsBelowName: true,
  });
  expect(header.lines).toBeGreaterThan(1);
});
