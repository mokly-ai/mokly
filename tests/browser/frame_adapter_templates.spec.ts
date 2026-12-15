import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  waitForFrameEvent,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { awaitViewerWork } from "./viewer_work.js";

/**
 * A screen whose authored `template` holds a component. The browser parses
 * the template's children, the component's markers included, into the
 * template's content, outside the document's tree.
 */
let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `<action.Component moklyInstance="before" label="Before" />
      <template><action.Component moklyInstance="templated" label="Templated" /></template>
      <action.Component moklyInstance="after" label="After" />`,
  });
});
test.afterAll(async () => fixture?.close());

/** The key of the instance with this id in the fixture's usage. */
const keyOf = (id: string): string =>
  fixture.usage.instances.find((instance) => instance.id === id)!.key;

/** The region id of the instance with this id in the fixture's usage. */
function regionOf(id: string): string {
  const key = keyOf(id);
  return fixture.usage.ranges.find(
    ({ target }) => target.kind === "instance" && target.instanceKey === key,
  )!.id;
}

/**
 * The element list and the instance list of the mounted page, each as the
 * tag and region of each layer with the places, and as the number of boxes
 * of each region, or as the code of the list's error.
 */
async function lists(page: Page) {
  const [layers, boundaries] = await awaitViewerWork(page, () =>
    window.holdViewerWork(
      (async () => {
        const { mounted } = window as unknown as FrameTestWindow;
        const settle = <T>(work: Promise<T>) =>
          work.catch((error: { code?: unknown }) => ({ error: error.code }));
        return Promise.all([
          settle(mounted.listElements!()),
          settle(mounted.listInstanceBoundaries()),
        ]);
      })(),
    ),
  );
  return {
    layers:
      "error" in layers
        ? layers
        : {
            layers: layers.layers.map(({ tag, region }) => [tag, region]),
            places: layers.places.map(({ region, position }) => [
              region,
              position,
            ]),
          },
    boxes:
      "error" in boundaries
        ? boundaries
        : Object.fromEntries(
            boundaries.flatMap(({ ranges }) =>
              ranges.map(({ id, boxes }) => [id, boxes.length]),
            ),
          ),
  };
}

test("a region in a parsed template takes the place of the template in the element and instance lists, and a keyboard click passes it", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture, undefined, undefined, false, false);
  expect(await lists(page)).toEqual({
    layers: {
      layers: [
        ["main", null],
        ["button", regionOf("before")],
        ["button", regionOf("after")],
      ],
      places: [[regionOf("templated"), 1]],
    },
    boxes: {
      [regionOf("before")]: 1,
      [regionOf("templated")]: 0,
      [regionOf("after")]: 1,
    },
  });
  // A keyboard click tests its target against the range of each region, the
  // template's too, and the frame reports the click or an error.
  await page
    .frameLocator("#frame")
    .getByRole("button", { name: "After" })
    .press("Enter");
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as FrameTestWindow).frameEvents
          .filter(({ type }) => type === "click" || type === "error")
          .at(-1),
      ),
    )
    .toMatchObject({ type: "click", key: keyOf("after") });
});

test("a copy that a page script stamps at the template's place holds the template's region", async ({
  page,
}) => {
  await mountCrossFrame(page, fixture, undefined, undefined, false, false);
  // The page stamps the template's content after the template, which keeps
  // its content.
  await waitForFrameEvent(page, "layers", () =>
    page
      .frameLocator("#frame")
      .locator("main template")
      .evaluate((template: HTMLTemplateElement) => {
        template.after(template.content.cloneNode(true));
      }),
  );
  expect(await lists(page)).toEqual({
    layers: {
      layers: [
        ["main", null],
        ["button", regionOf("before")],
        ["button", regionOf("templated")],
        ["button", regionOf("after")],
      ],
      places: [],
    },
    boxes: {
      [regionOf("before")]: 1,
      [regionOf("templated")]: 1,
      [regionOf("after")]: 1,
    },
  });
});
