import { expect } from "@playwright/test";

import { PROPS_SECTION_SHOWN } from "../../packages/viewer/src/shell/props_section.js";

import {
  detailsRow,
  hasMarker,
  markPage,
  tourRow,
  welcomeRow,
} from "./browse_assertions.js";
import { showProps } from "./live_props.js";
import {
  staticFramesLoaded,
  staticRequests,
} from "./static_delivery_assertions.js";
import { test } from "./static_test.js";
import { useCaseStepFrame, useCaseSteps } from "./use_case_steps.js";
import {
  canvasFrame,
  chooseScheme,
  chooseViewport,
  DOCUMENT_FRAME,
  expectFrameSource,
} from "./workspace_actions.js";

for (const viewport of ["mobile", "desktop"] as const) {
  test(`${viewport}: copied static navigation, fragments, history and reload use exact routes`, async ({
    page,
  }) => {
    const requests = staticRequests(page);
    await page.goto("/view/example/screens/welcome/");
    await chooseViewport(page, viewport);
    await markPage(page);
    const next = page
      .frameLocator(canvasFrame(viewport))
      .getByRole("link", { name: "View details", exact: true });
    await next.focus();
    await page.keyboard.press("Enter");
    // The destination's address names the kept viewport.
    await expect(page).toHaveURL(
      new RegExp(
        `/view/example/screens/details/\\?fragment=details&viewport=${viewport}$`,
      ),
    );
    await expect(page.locator(detailsRow)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectFrameSource(
      page.locator(canvasFrame(viewport)),
      /index\.(?:mobile|desktop)\.html#details$/,
    );
    expect(await hasMarker(page)).toBe(true);
    await page.goBack();
    await expect(page.locator("#mb-main h2")).toHaveText("Welcome");
    await page.goForward();
    await expect(page.locator("#mb-main h2")).toHaveText("Details");
    await page.reload();
    await expect(page.locator("#mb-main h2")).toHaveText("Details");
    // Each canvas frame keeps its own scheme: the Dark frame shows the dark
    // document at the fragment whatever the appearance.
    await chooseScheme(page, "dark");
    await expectFrameSource(
      page.locator(canvasFrame(viewport, "dark")),
      /\.dark\.html#details$/,
    );
    requests.assert();
  });
}

test("copied static search, folders, tags, details and flows retain the shell", async ({
  page,
}) => {
  const requests = staticRequests(page);
  await page.goto("/view/example/screens/welcome/");
  await markPage(page);
  await page.locator("[data-mokly-search]").fill("example/screens/details");
  await expect(page.locator(detailsRow)).toBeVisible();
  await expect(page.locator(welcomeRow)).toBeHidden();
  await page.locator("[data-mokly-search]").fill("");
  await page.locator("[data-mokly-tag-toggle]").click();
  await page
    .locator('[data-mokly-tag-picker] [data-mokly-tag="forms"]')
    .click();
  await expect(page.locator("[data-mokly-search]")).toHaveValue("tag:forms");
  await expect(page.locator(tourRow)).toBeHidden();
  await page.locator("[data-mokly-search]").fill("");
  // The entry's head shows the Details rows on every entry.
  const details = page.locator('[data-inspect-section="details"]');
  await expect(details).toBeVisible();
  await page.locator(detailsRow).click();
  await expect(details).toBeVisible();
  await page.locator(tourRow).click();
  await expect(useCaseSteps(page)).toHaveCount(2);
  // The use case keeps its own Light frames under Dark.
  await chooseScheme(page, "dark");
  for (const step of [1, 2])
    await expectFrameSource(
      useCaseStepFrame(page, step),
      /\/index\.desktop\.html$/,
    );
  expect(await hasMarker(page)).toBe(true);
  requests.assert();
});

// `path_history.test.ts` reads the extensionless and `/index.html` forms of
// the same address.
test("copied Markdown direct URL / survives reload", async ({ page }) => {
  const requests = staticRequests(page);
  await page.goto("/view/example/workspace-guide/");
  await expect(page.locator("#mb-main h2")).toHaveText("Workspace guide");
  await expect(page.frameLocator(DOCUMENT_FRAME).locator("body")).toContainText(
    "workspace",
  );
  await page.reload();
  await expect(page.locator("#mb-main h2")).toHaveText("Workspace guide");
  requests.assert();
});

test("copied component variants retain their fragment and read-only props after refresh", async ({
  page,
}) => {
  const requests = staticRequests(page);
  await page.goto("/view/example/components/action/disabled/?fragment=action");
  await expect(page.locator("#mb-main h2")).toContainText("Action");
  if (PROPS_SECTION_SHOWN) {
    // The routed saved variant's frame is selected, so Props shows its row.
    const props = await showProps(page);
    await expect(props).toContainText(
      "Open this catalogue locally to edit props.",
    );
    await expect(
      props.getByRole("heading", { name: "Saved props" }),
    ).toBeVisible();
    await expect(props).toContainText("disabled");
    await expect(props.locator("input, textarea, select")).toHaveCount(0);
  }
  await page.reload();
  await expect(page).toHaveURL(/\/action\/disabled\/\?fragment=action$/);
  await expect(page.locator("#mb-main h2")).toContainText("Action");
  requests.assert();
});

test("copied Current never polls revisions, opens events or requests renders", async ({
  page,
  request,
  baseURL,
}) => {
  const response = await request.get(`${baseURL}/mokly-viewer/index.json`);
  const index = await response.json();
  expect(index).not.toHaveProperty("live");
  expect(index.revision).toBe(0);
  expect(index.comparisonUrl).toBeNull();
  await page.clock.install();
  const requests = staticRequests(page);
  await page.goto("/view/example/screens/welcome/");
  await expect(page.locator("#mb-main h2")).toHaveText("Welcome");
  await staticFramesLoaded(page, "example/screens/welcome");
  await page.clock.fastForward(120_000);
  await page.locator(detailsRow).click();
  await expect(page.locator("#mb-main h2")).toHaveText("Details");
  await chooseViewport(page, "desktop");
  expect(
    requests.urls.filter((url) => url.endsWith("/mokly-viewer/index.json")),
  ).toHaveLength(1);
  expect(requests.urls.filter((url) => url.includes("/diffs/"))).toEqual([]);
  requests.assert();
});
