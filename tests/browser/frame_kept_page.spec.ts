/**
 * A host page that returns from the browser's back/forward cache keeps the
 * inspection of its frames. Each test leaves the page and goes back, and it
 * proves that the browser kept the page.
 */

import http from "node:http";
import type { AddressInfo } from "node:net";

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import { untilFrameLoads } from "./frame_load.js";
import type {} from "./viewer_harness.js";

// Playwright turns the cache off with this switch.
test.use({
  launchOptions: async ({ launchOptions }, use) =>
    use({
      ...launchOptions,
      ignoreDefaultArgs: ["--disable-back-forward-cache"],
    }),
});

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
let elsewhere: http.Server;

test.beforeAll(async () => {
  fixture = await viewerFixture();
  elsewhere = http.createServer((_request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(
      '<!doctype html><link rel="icon" href="data:,"><title>Elsewhere</title>',
    );
  });
  await new Promise<void>((resolve) =>
    elsewhere.listen(0, "127.0.0.1", resolve),
  );
});

test.afterAll(async () => {
  elsewhere?.close();
  await fixture?.close();
});

interface KeptWindow extends Window {
  /** The `persisted` value of each `pageshow` since the page loaded. */
  returns: boolean[];
}

const FRAME =
  '#one [data-mokly-stage] iframe[data-workspace-frame="mobile"][data-workspace-color-scheme="light"]';
const instance = () => ({
  screenPath: "home" as const,
  viewport: "mobile" as const,
  colorScheme: "light" as const,
  key: fixture.usage.instances[0]!.key,
});

async function openViewer(page: Page, cross: boolean) {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate((cross) => {
    const kept = window as unknown as KeptWindow;
    kept.returns = [];
    window.addEventListener("pageshow", ({ persisted }) =>
      kept.returns.push(persisted),
    );
    window.viewerHarness.start("one", {
      cross,
      defaultSelection: { screenPath: "home", viewport: "mobile" },
    });
  }, cross);
  await expect(page.locator(FRAME)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
}

/** Leave the page and go back to it, as the reader does. */
async function leaveAndReturn(page: Page) {
  const returns = await page.evaluate(
    () => (window as unknown as KeptWindow).returns,
  );
  const { port } = elsewhere.address() as AddressInfo;
  await page.goto(`http://127.0.0.1:${port}/`);
  await expect(page).toHaveTitle("Elsewhere");
  await page.evaluate(() => history.back());
  // A kept page has no second `load` event.
  await page.waitForURL(`${fixture.host.url}/**`, { waitUntil: "commit" });
  // Only a page that the browser kept still holds the earlier returns.
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as KeptWindow).returns ?? null),
    )
    .toEqual([...returns, true]);
}

/**
 * Move the content of the frame when the page returns. Playwright does not
 * reach the frame of a kept page, so the page that owns the document does it.
 */
async function moveAtReturn(page: Page, cross: boolean) {
  const frame = page.locator(FRAME);
  if (cross)
    await frame
      .contentFrame()
      .locator("body")
      .evaluate((body) =>
        window.addEventListener(
          "pageshow",
          () => (body.style.paddingTop = "40px"),
          { once: true },
        ),
      );
  else
    await frame.evaluate((element: HTMLIFrameElement) =>
      window.addEventListener(
        "pageshow",
        () => (element.contentDocument!.body.style.paddingTop = "40px"),
        { once: true },
      ),
    );
}

/** The frame's page reports the instance under the pointer. */
async function hoverInstance(page: Page, moved: number) {
  await page.mouse.move(3, 3);
  await page.evaluate(() => {
    window.viewerHarness.get("one").events.length = 0;
  });
  const box = (await page.locator(FRAME).boundingBox())!;
  await page.mouse.move(box.x + 12, box.y + moved + 8);
  await page.mouse.move(box.x + 15, box.y + moved + 10);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.some(
            ({ name, value }) =>
              name === "hover" &&
              Boolean((value as { instance?: unknown } | null)?.instance),
          ),
      ),
    )
    .toBe(true);
}

for (const cross of [false, true]) {
  const adapter = cross ? "a cross-origin" : "a same-origin";

  test(`${adapter} frame keeps its marker, its inspection and its pick at each return`, async ({
    page,
  }) => {
    await openViewer(page, cross);
    await page.evaluate((instance) => {
      window.viewerHarness.get("one").setMarkers([{ id: "note", instance }]);
    }, instance());
    const marker = page.locator('[data-mokly-marker="note"]');
    await expect(marker).toBeVisible();
    const top = async () => (await marker.boundingBox())!.y;
    const before = await top();
    await moveAtReturn(page, cross);
    await leaveAndReturn(page);
    // The marker follows its element.
    await expect.poll(top).toBeGreaterThan(before + 10);
    const moved = (await top()) - before;
    await hoverInstance(page, moved);
    await page.evaluate(async (instance) => {
      const { ref } = window.viewerHarness.get("one");
      await ref.current.highlightInstances([instance]);
      await ref.current.highlightInstances([]);
      await ref.current.startPick();
    }, instance());

    await leaveAndReturn(page);
    const box = (await page.locator(FRAME).boundingBox())!;
    await page.mouse.click(box.x + 14, box.y + moved + 8);
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.viewerHarness
            .get("one")
            .events.filter(({ name }) => name === "pick-end")
            .map(({ value }) => (value as { reason: string }).reason),
        ),
      )
      .toEqual(["selected"]);
  });
}

/** A page in which the test drops the messages of React's scheduler. */
interface DroppingWindow extends Window {
  dropping: boolean;
  dropped: number;
}

test("a frame gets its new mount after the browser dropped the task of a React render", async ({
  page,
}) => {
  // Firefox drops such a message when it keeps the page. Chrome does not, so
  // the test drops one.
  await page.addInitScript(() => {
    const open = window as unknown as DroppingWindow;
    open.dropped = 0;
    const { postMessage } = MessagePort.prototype;
    MessagePort.prototype.postMessage = function (
      this: MessagePort,
      ...message: Parameters<MessagePort["postMessage"]>
    ) {
      if (open.dropping) open.dropped++;
      else postMessage.apply(this, message);
    };
  });
  await openViewer(page, false);
  const frame = page.locator(FRAME);
  await page.evaluate(async (instance) => {
    const open = window as unknown as DroppingWindow;
    open.dropping = true;
    window.viewerHarness.get("one").setMarkers([{ id: "note", instance }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    open.dropping = false;
  }, instance());
  expect(
    await page.evaluate(() => (window as unknown as DroppingWindow).dropped),
  ).toBeGreaterThan(0);

  const highlight = () =>
    page.evaluate(
      (instance) =>
        window.viewerHarness
          .get("one")
          .ref.current.highlightInstances([instance])
          .then(
            () => "shown",
            () => "rejected",
          ),
      instance(),
    );
  await untilFrameLoads(frame, () =>
    frame.evaluate((element: HTMLIFrameElement) =>
      element.contentWindow!.location.assign("/static/unowned.html"),
    ),
  );
  expect(await highlight()).toBe("rejected");
  await untilFrameLoads(frame, () =>
    frame.evaluate((element: HTMLIFrameElement) =>
      element.contentWindow!.history.back(),
    ),
  );
  await expect.poll(highlight).toBe("shown");
});
