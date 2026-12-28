/**
 * Another scheme of a cross-origin frame while its first page still loads.
 * The end of that load and the navigation to the next page can pass each
 * other between two sites, because each site has its own browser process. A
 * mount in the same element then takes the wrong `load`, and the later one
 * ends it. So the frame opens the next page in a new element, which loads
 * once and keeps its mount.
 */

import { expect } from "@playwright/test";

import { decodeEntryDetail } from "../../packages/viewer/src/catalogue/detail_reader.js";
import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { hold } from "./page_clock.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture({
    extra: `import { defineUseCase } from "@mokly/mokly";
export const stepped = defineScreen({...metadata, path: "stepped", title: "Stepped", useCasePaths: ["tour"], props: {}, render: () => <main><h1>Stepped</h1><action.Component label="Visible" /><img alt="" src="https://images.test/held.svg" /></main>});
export const tour = defineUseCase({description: "Tour", path: "tour", title: "Tour", steps: [{screenPath: "stepped"}]});`,
  });
});

test.afterAll(async () => fixture?.close());

const IMAGE = {
  body: '<svg xmlns="http://www.w3.org/2000/svg" />',
  contentType: "image/svg+xml",
};

const FRAME = "#one [data-mokly-stage] iframe[data-mokly-frame-state]";

test("another scheme while the first cross-origin page loads opens a new element with one load and a live mount", async ({
  page,
}) => {
  const images = await hold(page, "https://images.test/held.svg");
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  // Another host name of the same server is another site than the viewer's.
  const site = fixture.frames.url.replace("127.0.0.1", "localhost");
  expect(site).not.toBe(fixture.frames.url);
  await page.evaluate((site) => {
    (window as unknown as { fixture: { baseUrl: string } }).fixture.baseUrl =
      site;
    document.addEventListener(
      "load",
      ({ target }) => {
        if (!(target instanceof HTMLIFrameElement)) return;
        target.dataset["loads"] = `${Number(target.dataset["loads"] ?? 0) + 1}`;
      },
      true,
    );
    window.viewerHarness.start("one", {
      cross: true,
      defaultSelection: {
        screenPath: "tour",
        viewport: "desktop",
        colorScheme: "light",
      },
    });
  }, site);
  const frame = page.locator(FRAME);
  await expect.poll(() => images.length).toBe(1);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");

  // A synchronous request keeps the viewer's page busy until the first page
  // has loaded, so its `load` event waits when the scheme changes.
  const first = (await (await frame.elementHandle())!.contentFrame())!;
  await page.route("**/busy", async (route) => {
    await images[0]!.fulfill(IMAGE);
    await first.waitForLoadState("load");
    await route.fulfill({ body: "" });
  });
  await page.evaluate(() => {
    const request = new XMLHttpRequest();
    request.open("GET", "/busy", false);
    request.send();
    document
      .querySelector<HTMLInputElement>('#one input[data-frames-toggle="dark"]')!
      .click();
  });
  await expect.poll(() => images.length).toBe(2);
  await images[1]!.fulfill(IMAGE);

  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect
    .poll(() => page.frames().map((shown) => new URL(shown.url()).pathname))
    .toContain("/static/mokly-generated/stepped/index.desktop.dark.html");
  await expect(frame).toHaveAttribute("data-loads", "1");
  const [stepped] = decodeEntryDetail(fixture.details.current["stepped"]!);
  const usage = stepped!.views.find(
    (view) => view.viewport === "desktop" && view.colorScheme === "dark",
  )!.usage;
  if (usage.status !== "ready") throw new Error("Fixture usage is not ready");
  // An ended mount rejects each call.
  await page.evaluate(
    (key) =>
      window.viewerHarness.get("one").ref.current.highlightInstance({
        screenPath: "stepped",
        stepIndex: 0,
        viewport: "desktop",
        colorScheme: "dark",
        key,
      }),
    usage.instances[0]!.key,
  );
});
