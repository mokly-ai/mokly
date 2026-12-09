import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: '<pane.Component moklyInstance="linked"><MockLink to="action">Open Action</MockLink></pane.Component>',
    paneRender:
      "(props) => <section style={{padding:12}}>{props.children}</section>",
  });
});
test.afterAll(async () => fixture?.close());

async function expectNoFrameNavigation(page: Page, click: () => Promise<void>) {
  const destinations = await page
    .locator("#frame")
    .evaluateHandle((frame: HTMLIFrameElement) => {
      const urls: string[] = [];
      frame.contentWindow!.navigation.addEventListener("navigate", (event) => {
        urls.push(event.destination.url);
      });
      return urls;
    });
  try {
    await click();
    expect(await destinations.jsonValue()).toEqual([]);
  } finally {
    await destinations.dispose();
  }
}

test("a local pick consumes a link before its click callback ends picking", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  // Direct adapter calls arrange a pick and attach the later listeners.
  const evidence = await page.evaluateHandle(
    async (key) => {
      const state = window as unknown as FrameTestWindow;
      const frame = document.querySelector<HTMLIFrameElement>("#frame")!;
      const evidence = { captured: 0, bubbled: 0 };
      frame.contentWindow!.addEventListener(
        "click",
        () => {
          evidence.captured++;
        },
        true,
      );
      frame.contentDocument!.addEventListener("click", () => {
        evidence.bubbled++;
      });
      state.mounted.subscribe((event) => {
        if (event.type === "click") void state.mounted.highlight([], "off");
      });
      await state.mounted.highlight([key], "pick");
      state.frameEvents = [];
      return evidence;
    },
    fixture.usage.instances.find(({ id }) => id === "linked")!.key,
  );
  try {
    await expectNoFrameNavigation(page, () =>
      page
        .frameLocator("#frame")
        .getByRole("link", { name: "Open Action" })
        .click(),
    );
    expect(await evidence.jsonValue()).toEqual({ captured: 0, bubbled: 0 });
    expect(
      await page.evaluate(() =>
        (window as unknown as FrameTestWindow).frameEvents
          .filter(({ type }) => type === "click" || type === "navigation")
          .map(({ type }) => type),
      ),
    ).toEqual(["click"]);
    await expect(
      page.frameLocator("#frame").getByRole("link", { name: "Open Action" }),
    ).toBeVisible();
  } finally {
    await evidence.dispose();
  }
});

test("local listener errors reach the host unchanged and later listeners receive the consumed pick", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  // The host installs a throwing listener and records the browser's error object.
  const evidence = await page.evaluateHandle(
    async (key) => {
      const state = window as unknown as FrameTestWindow;
      const failure = new Error("Local click listener failed");
      const evidence: {
        errors: unknown[];
        captured: number;
        delivered: string[];
      } = {
        errors: [],
        captured: 0,
        delivered: [],
      };
      window.addEventListener("error", (event) => {
        evidence.errors.push(event.error);
        event.preventDefault();
      });
      const frame = document.querySelector<HTMLIFrameElement>("#frame")!;
      frame.contentWindow!.addEventListener(
        "click",
        () => {
          evidence.captured++;
        },
        true,
      );
      state.unsubscribe();
      state.mounted.subscribe((event) => {
        if (event.type === "click") {
          evidence.delivered.push("throwing");
          throw failure;
        }
      });
      state.mounted.subscribe((event) => {
        state.frameEvents.push(event);
        if (event.type === "click") evidence.delivered.push("recording");
      });
      await state.mounted.highlight([key], "pick");
      state.frameEvents = [];
      return { evidence, failure };
    },
    fixture.usage.instances.find(({ id }) => id === "linked")!.key,
  );
  try {
    await expectNoFrameNavigation(page, () =>
      page
        .frameLocator("#frame")
        .getByRole("link", { name: "Open Action" })
        .click(),
    );
    expect(
      await evidence.evaluate(({ evidence, failure }) => ({
        sameError:
          evidence.errors.length === 1 && evidence.errors[0] === failure,
        captured: evidence.captured,
        delivered: evidence.delivered,
      })),
    ).toEqual({
      sameError: true,
      captured: 0,
      delivered: ["throwing", "recording"],
    });
    expect(
      await page.evaluate(() =>
        (window as unknown as FrameTestWindow).frameEvents
          .filter(
            ({ type }) =>
              type === "error" || type === "click" || type === "navigation",
          )
          .map(({ type }) => type),
      ),
    ).toEqual(["click"]);
  } finally {
    await evidence.dispose();
  }
});
