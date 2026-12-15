import { expect } from "@playwright/test";

import type * as LocalAdapter from "../../packages/frame/dist/adapters/same_origin_adapter.js";
import type { BrowserUsage } from "../../packages/viewer/tests/browser_documents.js";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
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

test("same-origin interface supports geometry, hover, click, scroll and disposal with scripts disabled", async ({
  page,
}) => {
  await page.goto(fixture.host.url);
  await page.evaluate(async (json) => {
    const { sameOriginAdapter } = (await import(
      `${location.origin}/test-adapters.js`
    )) as typeof LocalAdapter;
    const state = window as unknown as FrameTestWindow;
    state.frameEvents = [];
    state.mounted = await sameOriginAdapter().mount(
      document.querySelector<HTMLIFrameElement>("#frame")!,
      {
        url: new URL(
          "/static/mokly-generated/home/index.mobile.html",
          location.origin,
        ),
        usage: {
          ...(JSON.parse(json) as BrowserUsage),
        },
      },
    );
    // A host may move the boxes that it gets, for its own overlay. The
    // picks that follow must still use the boxes of the preview.
    state.unsubscribe = state.mounted.subscribe((event) => {
      state.frameEvents.push(event);
      if (event.type === "hover" || event.type === "click")
        for (const box of event.boxes) box.x += 10000;
    });
  }, JSON.stringify(fixture.usage));
  await expect(page.locator("#frame")).toHaveAttribute(
    "sandbox",
    "allow-same-origin",
  );
  const key = fixture.usage.instances.find((item) => item.id === "action")!.key;
  const frame = page.frameLocator("#frame");
  const boundaries = await page.evaluate(async () => {
    const listed = await (
      window as unknown as FrameTestWindow
    ).mounted.listInstanceBoundaries();
    for (const { ranges } of listed)
      for (const { boxes } of ranges) for (const box of boxes) box.x += 10000;
    return listed;
  });
  expect(boundaries).toHaveLength(fixture.usage.instances.length);
  await waitForFrameEvent(page, "hover", () =>
    frame.getByRole("button", { name: "Visible", exact: true }).hover(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          (window as unknown as FrameTestWindow).frameEvents.some(
            (event) => event.type === "hover" && event.key === key,
          ),
        key,
      ),
    )
    .toBe(true);
  await waitForFrameEvent(page, "click", () =>
    frame.getByRole("button", { name: "Visible", exact: true }).click(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          (window as unknown as FrameTestWindow).frameEvents.some(
            (event) => event.type === "click" && event.key === key,
          ),
        key,
      ),
    )
    .toBe(true);
  await page.evaluate(
    (key) => (window as unknown as FrameTestWindow).mounted.scrollTo(key),
    fixture.usage.instances.find((item) => item.id === "scroll")!.key,
  );
  await expect(
    frame.getByRole("button", { name: "Scroll", exact: true }),
  ).toBeInViewport();
  const result = await page.evaluate(async () => {
    const state = window as unknown as FrameTestWindow;
    const pending = state.mounted
      .listInstanceBoundaries()
      .catch((error: { code: string }) => error.code);
    state.mounted.dispose();
    state.mounted.dispose();
    return pending;
  });
  expect(result).toBe("disposed");
  await expect(frame.locator("[data-mokly-overlay]")).toHaveCount(0);
});

test("valid local logical navigation works without instance usage", async ({
  page,
}) => {
  await page.goto(fixture.host.url);
  await page.evaluate(async () => {
    const { sameOriginAdapter } = (await import(
      `${location.origin}/test-adapters.js`
    )) as typeof LocalAdapter;
    const state = window as unknown as FrameTestWindow;
    state.frameEvents = [];
    state.mounted = await sameOriginAdapter().mount(
      document.querySelector<HTMLIFrameElement>("#frame")!,
      {
        url: new URL(
          "/static/mokly-generated/home/index.mobile.html",
          location.origin,
        ),
        usage: { status: "unavailable" },
      },
    );
    state.unsubscribe = state.mounted.subscribe((event) =>
      state.frameEvents.push(event),
    );
  });
  await waitForFrameEvent(page, "navigation", () =>
    page
      .frameLocator("#frame")
      .getByRole("link", { name: "Open Action" })
      .click(),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as FrameTestWindow).frameEvents.some(
          (event) => event.type === "navigation",
        ),
      ),
    )
    .toBe(true);
  expect(page.url()).toBe(`${fixture.host.url}/`);

  await page.evaluate(() =>
    (window as unknown as FrameTestWindow).unsubscribe(),
  );
  await page
    .frameLocator("#frame")
    .getByRole("link", { name: "Open Action" })
    .click();
  await expect(
    page.frameLocator("#frame").getByRole("button", {
      name: "Continue",
      exact: true,
    }),
  ).toBeVisible();
});

test("temporary previews keep pick listeners without drawing and preserve logical navigation", async ({
  page,
}) => {
  await page.goto(fixture.host.url);
  await page.evaluate(
    async ({ path, usageJson }) => {
      const { temporaryPreviewAdapter } = (await import(
        `${location.origin}/test-adapters.js`
      )) as typeof LocalAdapter;
      const state = window as unknown as FrameTestWindow;
      const usage = JSON.parse(usageJson) as BrowserUsage;
      const frame = document.querySelector<HTMLIFrameElement>("#frame")!;
      frame.dataset["workspaceFrame"] = usage.viewport;
      state.frameEvents = [];
      state.mounted = await temporaryPreviewAdapter().mount(frame, {
        url: new URL(path, location.origin),
        usage,
      });
      state.unsubscribe = state.mounted.subscribe((event) =>
        state.frameEvents.push(event),
      );
      const key = usage.instances.find((item) => item.id === "action")!.key;
      await state.mounted.highlight([key], "pick");
    },
    {
      path: fixture.temporaryPath,
      usageJson: JSON.stringify(fixture.usage),
    },
  );

  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
  await waitForFrameEvent(page, "navigation", () =>
    page
      .frameLocator("#frame")
      .getByRole("link", { name: "Open Action" })
      .click(),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as FrameTestWindow).frameEvents.some(
          (event) =>
            event.type === "navigation" &&
            event.navigation.screenPath === "action",
        ),
      ),
    )
    .toBe(true);
  expect(page.url()).toBe(`${fixture.host.url}/`);
});
