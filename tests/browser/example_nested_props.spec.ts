/**
 * Live props on the Settings tools component on the example Serve host, under
 * the component controls contract and its design: an optional prop is unset
 * and set, a nested component that an edit shows brings its styles, Reset
 * restores the saved variant, and no edit writes a source file.
 */

import fs from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";

import { repositoryRoot } from "../helpers/fixture.js";

import { test } from "./browser_test.js";
import { showProps } from "./live_props.js";
import { canvasFrame, showPropsSection } from "./workspace_actions.js";

const SOURCE = path.join(
  repositoryRoot,
  "examples/basic/src/components/settings-tools/settings-tools.mokly.tsx",
);

/** The edited saved variant, whose row of the variant set shows the edit. */
const VARIANT = "example/components/settings-tools/search";

for (const viewport of ["desktop", "mobile"] as const)
  test(`${viewport}: props are temporary, unset and set an optional prop, and load the styles of a newly shown nested component`, async ({
    page,
  }) => {
    await page.setViewportSize(
      viewport === "mobile"
        ? { width: 390, height: 844 }
        : { width: 1280, height: 900 },
    );
    const source = await fs.readFile(SOURCE, "utf8");
    await showPropsSection(page);
    await page.goto(`/view/${VARIANT}/?viewport=${viewport}`);
    // The routed saved variant's frame is selected, so Props edits its row.
    // In the compact layout Inspect stands in the panel's sheet, whose
    // grabber expands it.
    const props = await showProps(page);
    if (viewport === "mobile")
      await page.getByRole("button", { name: "Expand panel" }).click();
    // The edited variant's row shows the edit in its Light and Dark frames;
    // the compact layout shows the routed variant's Light frame.
    const frameOf = (scheme: "dark" | "light") =>
      page.frameLocator(
        `${canvasFrame("desktop", scheme)}[data-workspace-variant="${VARIANT}"]`,
      );
    const frame = frameOf("light");
    const search = frame.getByRole("searchbox", { name: "Search settings" });
    const query = props.locator('[data-prop-control="query"]');
    await expect(query).toBeEditable();
    await expect(search).toHaveValue("notifications");

    await query.fill("New search");
    await expect(search).toHaveValue("New search");
    // A scheme change keeps the edit, and the Dark frame renders it. The
    // wide canvas shows that frame beside the Light frame. The compact layout
    // renders an edit in its shown frame only, so its picker picks the Dark
    // frame and then the Light frame again.
    const picker = page.getByRole("combobox", { name: "Frame" });
    if (viewport === "mobile")
      await picker.selectOption({ label: "Search · Dark" });
    await expect(
      frameOf("dark").getByRole("searchbox", {
        name: "Search settings",
        includeHidden: true,
      }),
    ).toHaveValue("New search");
    if (viewport === "mobile") {
      await picker.selectOption({ label: "Search · Light" });
      await expect(search).toHaveValue("New search");
    }
    // The edited row brings the nested Toolbar stylesheet into the preview.
    await props.locator('[data-prop-control="showToolbar"]').check();
    await expect(frame.locator(".example-toolbar")).toBeVisible();
    await expect(frame.getByRole("link", { name: "Browse details" })).toHaveCSS(
      "cursor",
      "pointer",
    );
    await expect(frame.locator(".example-toolbar")).toHaveCSS(
      "border-radius",
      "12px",
    );
    const supplied = props.getByRole("checkbox", { name: "Set Query" });
    await supplied.uncheck();
    await expect(query).toBeHidden();
    await expect(search).toHaveValue("");
    await expect(frame.locator(".example-toolbar")).toBeVisible();
    await supplied.check();
    await expect(query).toHaveValue("New search");
    await expect(search).toHaveValue("New search");

    await props.getByRole("button", { name: "Reset to Search" }).click();
    await expect(frame.locator(".example-toolbar")).toHaveCount(0);
    await expect(search).toHaveValue("notifications");
    await expect(query).toHaveValue("notifications");
    expect(await fs.readFile(SOURCE, "utf8")).toBe(source);
  });
