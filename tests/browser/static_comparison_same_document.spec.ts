import fs from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";

import {
  deliveryIndex,
  deliveryRequests,
} from "./comparison_delivery_assertions.js";
import { pinnedPaneAddress } from "./comparison_frames.js";
import { comparisonSection, paneFrame } from "./comparison_sections.js";
import {
  comparisonPaths,
  copiedComparisonDirectory,
  test,
} from "./comparison_test.js";
import { chooseMode } from "./comparison_ui.js";
import { NARROW_WINDOW, viewportFrame } from "./workspace_actions.js";

test("a static comparison loads one current document and shows the before stylesheet", async ({
  page,
  request,
  baseURL,
}) => {
  const entry = comparisonPaths.darkOnly;
  const { generation } = await deliveryIndex(request, baseURL!);
  const before = pinnedPaneAddress(
    generation,
    "before",
    entry,
    "mobile",
    "dark",
  );
  const current = pinnedPaneAddress(
    generation,
    "after",
    entry,
    "mobile",
    "dark",
  );
  const traffic = deliveryRequests(page);

  await page.setViewportSize(NARROW_WINDOW);
  await page.goto("/view/" + entry + "/?viewport=mobile&scheme=dark");
  await expect(
    page.frameLocator(viewportFrame("mobile")).getByRole("heading", {
      name: "Dusk screen",
    }),
  ).toHaveCSS("color", "rgb(240, 200, 120)");
  const failed: string[] = [];
  page.on("requestfailed", (request) => failed.push(request.url()));
  await chooseMode(page, "Side by side");
  const section = comparisonSection(page, "mobile", "dark");
  for (const [side, color] of [
    ["before", "rgb(200, 200, 200)"],
    ["after", "rgb(240, 200, 120)"],
  ] as const) {
    const frame = paneFrame(section, side);
    await expect(frame).toHaveAttribute("data-mokly-preview-source", current);
    await expect(
      frame.contentFrame().getByRole("heading", { name: "Dusk screen" }),
    ).toHaveCSS("color", color);
  }
  expect(traffic.paneDocuments).toEqual([current]);
  expect(traffic.urls).not.toContain(before);
  expect(failed).toEqual([]);
  traffic.assert();
  await expect(
    fs.stat(path.join(copiedComparisonDirectory(), new URL(before).pathname)),
  ).rejects.toMatchObject({ code: "ENOENT" });
});
