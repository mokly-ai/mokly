import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";

interface RequestTestWindow extends FrameTestWindow {
  requestCode: string | null;
}

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: '<MockLink to="action">Self</MockLink><MockLink to="action" target="_top">Top</MockLink><MockLink to="action" target="_parent">Parent</MockLink><MockLink to="action" target="_blank">Blank</MockLink><MockLink to="action" target="preview">Named</MockLink><a href="#local">Local</a><span id="local" /><a href="https://external.example.test/docs">External</a>',
  });
});
test.afterAll(async () => {
  await fixture?.close();
});

test("cross-origin native activations report bounded targets and modifiers without navigation", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture);
  const frame = page.frameLocator("#frame");
  const initial = page
    .frames()
    .find((child) => child.url().startsWith(fixture.frames.url))!
    .url();
  for (const [name, target] of [
    ["Self", { kind: "self" }],
    ["Top", { kind: "top" }],
    ["Parent", { kind: "parent" }],
    ["Blank", { kind: "blank" }],
    ["Named", { kind: "named", name: "preview" }],
  ] as const) {
    await page.evaluate(() => {
      (window as unknown as FrameTestWindow).frameEvents = [];
    });
    await waitForFrameEvent(page, "navigation", () =>
      frame.getByRole("link", { name, exact: true }).click(),
    );
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as unknown as FrameTestWindow).frameEvents.filter(
            (event) => event.type === "navigation",
          ),
        ),
      )
      .toEqual([
        {
          type: "navigation",
          navigation: { screenPath: "action", activation: "primary", target },
        },
      ]);
  }
  for (const [options, activation] of [
    [{ modifiers: ["Control"] }, "modified"],
    [{ button: "middle" }, "middle"],
  ] as const) {
    await page.evaluate(() => {
      (window as unknown as FrameTestWindow).frameEvents = [];
    });
    await waitForFrameEvent(page, "navigation", () =>
      frame
        .getByRole("link", { name: "Self", exact: true })
        .click(
          "modifiers" in options
            ? { modifiers: [...options.modifiers] }
            : options,
        ),
    );
    await expect
      .poll(() =>
        page.evaluate(() =>
          (window as unknown as FrameTestWindow).frameEvents.filter(
            (event) => event.type === "navigation",
          ),
        ),
      )
      .toEqual([
        {
          type: "navigation",
          navigation: {
            screenPath: "action",
            activation,
            target: { kind: "self" },
          },
        },
      ]);
  }
  expect(page.url()).toBe(`${fixture.host.url}/`);
  expect(page.context().pages()).toHaveLength(1);
  expect(
    page
      .frames()
      .find((child) => child.url().startsWith(fixture.frames.url))!
      .url(),
  ).toBe(initial);
  await page.evaluate(() => {
    (window as unknown as FrameTestWindow).frameEvents = [];
  });
  await frame.getByRole("link", { name: "Local", exact: true }).click();
  expect(
    page
      .frames()
      .find((child) => child.url().startsWith(fixture.frames.url))!
      .url(),
  ).toBe(`${initial}#local`);
  expect(
    await page.evaluate(() =>
      (window as unknown as FrameTestWindow).frameEvents.filter(
        (event) => event.type === "navigation",
      ),
    ),
  ).toEqual([]);
});

test("a cross-origin external link reaches the host, which may open it in a new tab", async ({
  page,
}) => {
  const external = "https://external.example.test/docs";
  await page.context().route(external, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head><link rel="icon" href="data:,"><title>External</title></head><body>External</body></html>',
    }),
  );
  await mountCrossFrame(page, fixture);
  const child = page
    .frames()
    .find((frame) => frame.url().startsWith(fixture.frames.url))!;
  const initial = child.url();
  // The host opens the tab after the message arrives, as the viewer does.
  await page.evaluate(() => {
    (window as unknown as FrameTestWindow).mounted.subscribe((event) => {
      if (event.type === "external-link")
        window.open(event.url, "_blank", "noopener");
    });
  });
  const opened = page.context().waitForEvent("page");
  await page
    .frameLocator("#frame")
    .getByRole("link", { name: "External", exact: true })
    .click();
  const tab = await opened;
  await expect(tab).toHaveURL(external);
  expect(
    await page.evaluate(() =>
      (window as unknown as FrameTestWindow).frameEvents.filter(
        (event) => event.type === "external-link",
      ),
    ),
  ).toEqual([{ type: "external-link", url: external }]);
  expect(child.url()).toBe(initial);
});

test("an unanswered request expires after five seconds and disposes pending work", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.addEventListener("message", (event) => {
      if (window.name !== "drop-probe-requests") return;
      const message = JSON.parse(event.data) as { type: string };
      if (message.type === "list") event.stopImmediatePropagation();
    });
  });
  await mountCrossFrame(page, fixture);
  const child = page
    .frames()
    .find((frame) => frame.url().startsWith(fixture.frames.url))!;
  await child.evaluate(() => {
    window.name = "drop-probe-requests";
  });
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await page.evaluate(() => {
    const state = window as unknown as RequestTestWindow;
    state.requestCode = null;
    void state.mounted.listInstanceBoundaries().then(
      () => {
        state.requestCode = "answered";
      },
      (error: { code: string }) => {
        state.requestCode = error.code;
      },
    );
  });
  await page.clock.runFor(4_999);
  expect(
    await page.evaluate(
      () => (window as unknown as RequestTestWindow).requestCode,
    ),
  ).toBeNull();
  await page.clock.runFor(1);
  expect(
    await page.evaluate(
      () => (window as unknown as RequestTestWindow).requestCode,
    ),
  ).toBe("timeout");
  expect(
    await page.evaluate(() =>
      (window as unknown as FrameTestWindow).mounted
        .listInstanceBoundaries()
        .catch((error: { code: string }) => error.code),
    ),
  ).toBe("disposed");
  await expect(
    page.frameLocator("#frame").locator("[data-mokly-overlay]"),
  ).toHaveCount(0);
});
