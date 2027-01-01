import { expect } from "@playwright/test";

import { hasMarker, markPage, shellRoot } from "./browse_assertions.js";
import { searchCatalogue, searchField } from "./catalogue_search.js";
import { framesToggle } from "./panel_parts.js";
import {
  documentMark,
  folder,
  markDocument,
  test,
  toggleFolder,
  watchedScreen,
} from "./watch_fixture.js";
import {
  canvasFrame,
  chooseScheme,
  chooseViewport,
  expectFrameSource,
  expectFrameTakesInput,
  openCatalogueSheet,
  viewportFrame,
} from "./workspace_actions.js";

test("watched authored edits replace the changed document and retain Browse state", async ({
  page,
  watched,
}) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`${watched.url}/mokly-viewer/events`, async (route) => {
    await held;
    await route.continue();
  });
  try {
    await page.goto(`${watched.url}/view/fixture/screens/home/`);
    await markPage(page);
    const screens = folder(page, "screens");
    const archive = folder(page, "archive");
    await expect(screens).toHaveAttribute("open", "");
    await toggleFolder(screens);
    await searchCatalogue(page, "home");
    await expect(screens).toHaveAttribute("open", "");
    await expect(archive).toHaveAttribute("open", "");
    await chooseViewport(page, "mobile");
    await chooseScheme(page, "dark");
    // The canvas's Mobile · Dark frame shows the dark document.
    const canvas = page.locator(canvasFrame("mobile", "dark"));
    await expectFrameSource(canvas, /home\/index\.mobile\.dark\.html$/u);
    await expect(canvas.contentFrame().locator("h1")).toHaveText(
      "Original home",
    );
    await page.setViewportSize({ width: 420, height: 900 });
    await openCatalogueSheet(page);
    // Below the layout breakpoint the compact layout shows one frame, the
    // frame of the chosen viewport and scheme: Mobile · Dark.
    const frame = page.locator(viewportFrame("mobile"));
    await expect(frame).toHaveAttribute("data-workspace-color-scheme", "dark");
    await expectFrameSource(frame, /home\/index\.mobile\.dark\.html$/u);
    await expect(frame.contentFrame().locator("h1")).toHaveText(
      "Original home",
    );
    await markDocument(frame);
    const keys = await watched.screenKeys("screens/home");
    const untouched = await watched.screenKeys("screens/details");
    await watched.change(
      () =>
        watched.write(
          "specs/fixture/screens/home.screen.html",
          watchedScreen("Home", '<h1 data-watch-version="2">Updated home</h1>'),
        ),
      async () =>
        (await watched.screenKeys("screens/home")).every(
          (key, offset) => key !== keys[offset],
        ),
    );
    expect(await watched.screenKeys("screens/details")).toEqual(untouched);
    release();
    await expect(
      frame.contentFrame().locator('[data-watch-version="2"]'),
    ).toHaveText("Updated home");
    await expectFrameSource(frame, /home\/index\.mobile\.dark\.html$/u);
    expect(await documentMark(frame)).toBeUndefined();
    expect(await hasMarker(page)).toBe(true);
    await expect(page.locator("#mb-main h2")).toHaveText("Home");
    await expect(searchField(page)).toHaveValue("home");
    await expect(screens).toHaveAttribute("open", "");
    await expect(archive).toHaveAttribute("open", "");
    await expect(page.locator(viewportFrame("desktop"))).toHaveCount(0);
    await expect(page.locator(shellRoot)).toHaveAttribute(
      "data-mokly-color-scheme",
      "dark",
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-mokly-theme",
      "dark",
    );
    await expect(page.locator("[data-mokly-appearance-select]")).toHaveValue(
      "dark",
    );
    // The publication keeps the Frames filter's choice of the Mobile frames.
    await expect(framesToggle(page, "desktop")).not.toBeChecked();
    await expect(page.locator(".mbk[data-mokly-shell]")).toHaveAttribute(
      "data-drawer",
      "open",
    );
    await searchCatalogue(page, "");
    await expect(screens).not.toHaveAttribute("open", "");
    await expect(archive).not.toHaveAttribute("open", "");
  } finally {
    release();
  }
});

test("watched publications keep collapsed active ancestry until a route change reveals it", async ({
  page,
  watched,
}) => {
  await page.goto(`${watched.url}/view/fixture/screens/home/`);
  await chooseViewport(page, "mobile");
  await markPage(page);
  const screens = folder(page, "screens");
  await toggleFolder(screens);
  await searchCatalogue(page, "home");
  await expect(screens).toHaveAttribute("open", "");
  await toggleFolder(screens);
  const keys = await watched.screenKeys("screens/home");
  await watched.change(
    () =>
      watched.write(
        "specs/fixture/screens/home.screen.html",
        watchedScreen(
          "Home",
          '<h1>Edited home</h1><a href="mock:./details">Details</a>',
        ),
      ),
    async () => (await watched.screenKeys("screens/home"))[0] !== keys[0],
  );
  const frame = page.frameLocator(canvasFrame("mobile"));
  await expect(frame.locator("h1")).toHaveText("Edited home");
  expect(await hasMarker(page)).toBe(true);
  await expect(searchField(page)).toHaveValue("home");
  await expect(screens).not.toHaveAttribute("open", "");
  await searchCatalogue(page, "");
  await expect(screens).not.toHaveAttribute("open", "");
  await expectFrameTakesInput(frame.owner());
  await frame.getByRole("link", { name: "Details", exact: true }).click();
  // The destination's address names the kept Mobile viewport.
  await expect(page).toHaveURL(
    /\/view\/fixture\/screens\/details\/\?viewport=mobile$/u,
  );
  await expect(screens).toHaveAttribute("open", "");
  expect(await hasMarker(page)).toBe(true);
});
