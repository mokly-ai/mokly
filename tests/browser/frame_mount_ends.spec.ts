/**
 * Two ends of a cross-origin mount. A later load is no failure, also while
 * the shell still applies a usage change that came during the mount: the
 * frame keeps its page and becomes ready with no error. A request with no
 * reply fails the frame, and the host hears of the frame and its markers.
 */

import { expect, type Frame, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => fixture?.close());

// WebKit reports the host's read of a document on another origin.
test.beforeEach(({ allowBrowserError }) =>
  allowBrowserError({ kind: "pageerror", message: /accessing a frame/u }),
);

/** The host messages that a frame holds, in the window of its page. */
interface HeldWindow extends Window {
  held: string[];
  hold(types: readonly string[]): void;
  letThrough(type: string): void;
}

/** Hold each host message of a type in `types` in the page of each frame. */
async function holdMessages(page: Page, types: readonly string[]) {
  await page.addInitScript(
    ({ origin, types }) => {
      if (location.origin !== origin) return;
      const open = window as unknown as HeldWindow;
      const holding = new Set(types);
      const waiting: { event: MessageEvent; type: string }[] = [];
      open.held = [];
      window.addEventListener(
        "message",
        (event) => {
          const { type } = JSON.parse(String(event.data)) as { type: string };
          if (!event.isTrusted || !holding.has(type)) return;
          event.stopImmediatePropagation();
          waiting.push({ event, type });
          open.held.push(type);
        },
        true,
      );
      open.hold = (types) => types.forEach((type) => holding.add(type));
      open.letThrough = (type) => {
        holding.delete(type);
        for (const { event } of waiting.filter((item) => item.type === type))
          // Firefox takes no window of another process as a new event's source.
          window.dispatchEvent(
            Object.defineProperty(
              new MessageEvent("message", {
                data: event.data as unknown,
                origin: event.origin,
              }),
              "source",
              { value: event.source },
            ),
          );
      };
    },
    { origin: fixture.frames.url, types },
  );
}

const held = (frame: Frame) =>
  frame.evaluate(() => (window as unknown as HeldWindow).held);

test("a later load while a usage change waits keeps the page and shows no error", async ({
  page,
}) => {
  await holdMessages(page, ["hello", "subscribe"]);
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  // The details, which hold the usage, come after the mount starts.
  await page.evaluate(() => {
    const arrived = new Promise<void>((resolve) =>
      window.addEventListener("details", () => resolve(), { once: true }),
    );
    window.viewerHarness.flush(() => {
      const host = window.viewerHarness.start("one", {
        cross: true,
        defaultSelection: { screenPath: "home", viewport: "desktop" },
      });
      const detail = host.props.detail!;
      host.props = {
        ...host.props,
        detail: async (...request) => {
          await arrived;
          return detail(...request);
        },
      };
      host.render();
    });
  });
  const frame = page.locator(
    '#one [data-mokly-stage] iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="light"]',
  );
  const inner = (await (await frame.elementHandle())!.contentFrame())!;
  await expect.poll(() => held(inner)).toContain("hello");
  await page.evaluate(() => window.dispatchEvent(new Event("details")));
  await expect(
    page.locator("#one").getByText("A browser fixture"),
  ).toBeVisible();
  await inner.evaluate(() =>
    (window as unknown as HeldWindow).letThrough("hello"),
  );
  await expect.poll(() => held(inner)).toContain("subscribe");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "loading");

  await Promise.all([
    inner.waitForNavigation(),
    inner.evaluate(() => location.reload()),
  ]);
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.getByText("This preview could not be loaded.")).toHaveCount(
    0,
  );
  await expect(inner.locator("button").first()).toBeVisible();
});

test("a request with no reply fails the frame and tells the host of the frame and its markers", async ({
  page,
}) => {
  await holdMessages(page, []);
  await page.clock.install();
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  const instance = {
    screenPath: "home",
    viewport: "mobile",
    colorScheme: "light",
    key: fixture.usage.instances[0]!.key,
  } as const;
  await page.evaluate((instance) => {
    window.viewerHarness
      .start("one", {
        cross: true,
        defaultSelection: { screenPath: "home", viewport: "mobile" },
      })
      .setMarkers([{ id: "note", instance }]);
  }, instance);
  const frame = page.locator(
    '#one [data-mokly-stage] iframe[data-workspace-frame="mobile"][data-workspace-color-scheme="light"]',
  );
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator("[data-marker-content]")).toBeVisible();
  const inner = (await (await frame.elementHandle())!.contentFrame())!;
  await inner.evaluate(() =>
    (window as unknown as HeldWindow).hold(["highlight", "list"]),
  );
  await page.evaluate((instance) => {
    const host = window.viewerHarness.get("one");
    host.events.length = 0;
    host.ref.current.highlightInstance(instance).catch(() => {});
  }, instance);
  await expect.poll(() => held(inner)).not.toEqual([]);
  await page.clock.runFor(5000);

  await expect(frame).toHaveAttribute("data-mokly-frame-state", "error");
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.viewerHarness
          .get("one")
          .events.filter(({ name }) => name === "error" || name === "markers")
          .map(({ name, value }) =>
            name === "error" ? (value as { code: string }).code : value,
          ),
      ),
    )
    .toEqual([
      "frame",
      "markers",
      [{ id: "note", status: "unavailable", cause: "unknown" }],
    ]);

  // The next load ends the failed session, so its marker has no frame that
  // could measure it, and the frame still shows the failure.
  await inner.evaluate(() => location.reload());
  await expect
    .poll(() =>
      page.evaluate(() => window.viewerHarness.get("one").events.at(-1)),
    )
    .toEqual({
      name: "markers",
      value: [{ id: "note", status: "unavailable", cause: "pending" }],
    });
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "error");
});
