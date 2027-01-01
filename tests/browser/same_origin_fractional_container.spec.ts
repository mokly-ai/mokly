import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";
import { listedIds } from "./frame_layer_ids.js";

// A box of 300.4 pixels has an `offsetHeight` of 300 whole pixels. The same
// small difference is a real scale when a zoom, a drawing, or a transform
// gives it.
const CONTAINERS = {
  fraction: "300.4px",
  turned: "300.4px",
  both: "300.4px",
  zoomed: "300px",
  drawn: "300px",
  scaled: "300px",
  slotted: "300px",
};
type Name = keyof typeof CONTAINERS;

const container = (name: Name, style = "") =>
  `<div id="${name}" style={{width:100,height:"${CONTAINERS[name]}",overflow:"hidden",${style}}}>
    <div style={{height:10000}} /><action.Component moklyInstance="in-${name}" label="in-${name}" /><div style={{height:1000}} />
  </div>`;

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: `${container("fraction")}
    ${container("turned", 'transform:"rotate(180deg)"')}
    <div style={{transform:"scale(1.001)"}}>${container("both")}</div>
    <div style={{zoom:1.001}}>${container("zoomed")}</div>
    <svg width="400.4" height="500.5" viewBox="0 0 400 500"><foreignObject width="400" height="500">${container("drawn")}</foreignObject></svg>
    <div style={{transform:"scale(1.001)"}}>${container("scaled")}</div>
    <div id="host">${container("slotted")}</div>`,
    actionRender: `(props) => <div id={props.label} style={{width:20,height:40,background:"red"}} />`,
  });
});
test.afterAll(async () => fixture?.close());

test("a scroll request reaches a far target in a container with a fractional size or a small scale", async ({
  page,
}) => {
  await mountLocalFrame(page, fixture);
  const idOf = await listedIds(page);
  const targets = (Object.keys(CONTAINERS) as Name[]).map((name) => ({
    name,
    element: idOf(`in-${name}`),
    key: fixture.usage.instances.find(({ id }) => id === `in-${name}`)!.key,
  }));
  const offsets = await page.evaluate(async (targets) => {
    const { mounted } = window as unknown as FrameTestWindow;
    const doc =
      document.querySelector<HTMLIFrameElement>("#frame")!.contentDocument!;
    // A shadow tree scales the content that its slot shows.
    const scale = doc.createElement("div");
    scale.style.transform = "scale(1.001)";
    scale.append(doc.createElement("slot"));
    doc.getElementById("host")!.attachShadow({ mode: "open" }).append(scale);
    const found: Record<string, number[]> = {};
    for (const { name, element, key } of targets) {
      const container = doc.getElementById(name)!;
      await mounted.scrollToElement!(element);
      const afterElement = container.scrollTop;
      container.scrollTop = 0;
      await mounted.scrollTo(key);
      found[name] = [afterElement, container.scrollTop].map(Math.round);
    }
    return found;
  }, targets);
  // The last 300 pixels before the end of the target, at 10,040 pixels.
  const end = [9740, 9740];
  expect(offsets).toEqual({
    fraction: end,
    turned: end,
    both: end,
    zoomed: end,
    drawn: end,
    scaled: end,
    slotted: end,
  });
});
