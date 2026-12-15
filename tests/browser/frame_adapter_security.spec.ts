import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { documentFavicon } from "./document_error_allowance.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture();
});
test.afterAll(async () => {
  await fixture?.close();
});

test("frame probe ignores wrong-origin/source/nonce, unknown fields and oversized requests", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const child = page
    .frames()
    .find((frame) => frame.url().startsWith(fixture.frames.url))!;
  // The probe's own `ready` gives the session's envelope.
  const { nonce, version } = await page.evaluate(() => {
    const ready = (window as unknown as FrameTestWindow).wire.find(
      (message) => message.type === "ready",
    )!;
    return { nonce: ready.nonce as string, version: ready.version as number };
  });
  const key = fixture.usage.instances.find(
    (instance) => instance.id === "action",
  )!.key;
  const request = {
    channel: "mokly-frame-probe",
    version,
    nonce,
    type: "highlight",
    requestId: 100,
    keys: [key],
    mode: "pick",
  };
  await child.evaluate(
    ({ request, host }) => {
      for (const [data, origin, source] of [
        [JSON.stringify(request), "https://wrong.test", window.parent],
        [JSON.stringify(request), host, window],
        [
          JSON.stringify({ ...request, nonce: "f".repeat(32) }),
          host,
          window.parent,
        ],
        [JSON.stringify({ ...request, extra: true }), host, window.parent],
        [JSON.stringify({ ...request, version: 5 }), host, window.parent],
        [JSON.stringify({ ...request, version: 3 }), host, window.parent],
        [JSON.stringify({ ...request, version: 4 }), host, window.parent],
        [
          JSON.stringify({
            ...request,
            keys: Array(1025).fill(request.keys[0]),
          }),
          host,
          window.parent,
        ],
        [" ".repeat(262145), host, window.parent],
      ] as const)
        window.dispatchEvent(
          new MessageEvent("message", { data, origin, source }),
        );
    },
    { request, host: fixture.host.url },
  );
  await expect(
    page.frameLocator("#frame").locator("[data-mokly-overlay]"),
  ).toHaveCount(0);
  await page.evaluate(async () => {
    await (
      window as unknown as FrameTestWindow
    ).mounted.listInstanceBoundaries();
  });
  const replies = await page.evaluate(() =>
    (window as unknown as FrameTestWindow).wire.filter(
      (message) => message.requestId === 100,
    ),
  );
  expect(replies).toEqual([]);
  await page.evaluate(
    ({ request, origin }) =>
      document
        .querySelector<HTMLIFrameElement>("#frame")!
        .contentWindow!.postMessage(JSON.stringify(request), origin),
    { request, origin: fixture.frames.url },
  );
  await expect(
    page.frameLocator("#frame").locator("[data-mokly-overlay]"),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as FrameTestWindow).wire.filter(
            (message) => message.type === "ack" && message.requestId === 100,
          ).length,
      ),
    )
    .toBe(1);
  await page.evaluate(
    ({ request, origin }) =>
      document
        .querySelector<HTMLIFrameElement>("#frame")!
        .contentWindow!.postMessage(
          JSON.stringify({ ...request, keys: [], mode: "off" }),
          origin,
        ),
    { request, origin: fixture.frames.url },
  );
  await expect(
    page.frameLocator("#frame").locator("[data-mokly-overlay]"),
  ).toHaveCount(0);
  await waitForFrameEvent(page, "click", () =>
    page
      .frameLocator("#frame")
      .getByRole("button", { name: "Visible", exact: true })
      .click(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as FrameTestWindow).frameEvents.filter(
            (event) => event.type === "click",
          ).length,
      ),
    )
    .toBe(1);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as FrameTestWindow).wire.filter(
          (message) => message.type === "ack" && message.requestId === 100,
        ).length,
    ),
  ).toBe(1);
  await page.evaluate(() =>
    (window as unknown as FrameTestWindow).mounted.dispose(),
  );
  await expect(
    page.frameLocator("#frame").locator("[data-mokly-overlay]"),
  ).toHaveCount(0);
});

test("host rejects forged frame events and accepts only its active subscribed session", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const events = await waitForFrameEvent(page, "geometry", () =>
    page.evaluate((origin) => {
      const state = window as unknown as FrameTestWindow;
      state.frameEvents = [];
      const source =
        document.querySelector<HTMLIFrameElement>("#frame")!.contentWindow!;
      // The probe's own `ready` gives the session's envelope.
      const { nonce, version } = state.wire.find(
        (message) => message.type === "ready",
      )!;
      const event = {
        channel: "mokly-frame-probe",
        version,
        nonce,
        type: "geometry",
      };
      for (const [data, sender, from] of [
        [JSON.stringify(event), "https://wrong.test", source],
        [JSON.stringify(event), origin, window],
        [JSON.stringify({ ...event, nonce: "f".repeat(32) }), origin, source],
        [JSON.stringify({ ...event, extra: true }), origin, source],
        [JSON.stringify({ ...event, version: 4 }), origin, source],
        [JSON.stringify({ ...event, version: 5 }), origin, source],
        [" ".repeat(262145), origin, source],
      ] as const)
        window.dispatchEvent(
          new MessageEvent("message", { data, origin: sender, source: from }),
        );
      const ignored = state.frameEvents.length;
      window.dispatchEvent(
        new MessageEvent("message", {
          data: JSON.stringify({
            ...event,
            type: "click",
            key: "f".repeat(64),
            boxes: [],
          }),
          origin,
          source,
        }),
      );
      window.dispatchEvent(
        new MessageEvent("message", {
          data: JSON.stringify(event),
          origin,
          source,
        }),
      );
      return { ignored, accepted: state.frameEvents };
    }, fixture.frames.url),
  );
  expect(events).toEqual({
    ignored: 0,
    accepted: [
      { type: "error", code: "invalid-message" },
      { type: "geometry" },
    ],
  });
});

test("loading the published script directly never starts inspection or navigation interception", async ({
  page,
  allowBrowserError,
}) => {
  documentFavicon(allowBrowserError, fixture.frames.url);
  await page.goto(
    `${fixture.frames.url}/static/mokly-generated/home/index.mobile.html`,
  );
  const facts = await page.evaluate(() => ({
    maps: document.querySelectorAll("template[data-mokly-frame-probe]").length,
    overlays: document.querySelectorAll("[data-mokly-overlay]").length,
  }));
  expect(facts).toEqual({ maps: 1, overlays: 0 });
  await page.getByRole("link", { name: "Open Action" }).click();
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(
    /\/static\/mokly-generated\/action\/index\.mobile\.html$/,
  );
});
