/**
 * The intent in a viewer that an application embeds. A press on a link of
 * the viewer's tree loads the screen behind the live page, as in the
 * standalone shell, and so does a pointer or focus that rests on it. A link
 * in a slot of the host loads nothing, because a click on it does not open a
 * screen in place.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { INTENT_REST_MS } from "../src/shell/standby_intent.js";

import { flush } from "./data_fakes.js";
import { isStandby, page } from "./standby_fixture.js";
import { standbyViewer as hostViewer } from "./standby_viewer_fixture.js";

const DETAILS = "product/browse/details";

test("in an embedded viewer a press on a link of the tree loads the screen behind the live page", async (t) => {
  const host = await hostViewer(t);
  assert.equal(host.loads(), 0);
  await host.step(() => {
    fireEvent.pointerDown(host.tree, { button: 0 });
  });
  assert.equal(host.loads(), 1);
});

test("in an embedded viewer a press on a link in a slot of the host loads nothing", async (t) => {
  const host = await hostViewer(t);
  const href = host.tree.getAttribute("href")!;
  host.rendered.rerender(
    host.viewer({
      slots: {
        topBarEnd: (
          <a data-host-link="" href={href}>
            Details
          </a>
        ),
      },
    }),
  );
  await act(flush);
  const slotted = host.rendered.container.querySelector("[data-host-link]");
  assert.ok(slotted);
  await host.step(() => {
    fireEvent.pointerDown(slotted, { button: 0 });
  });
  assert.equal(host.loads(), 0);
  await host.step(() => {
    fireEvent.pointerDown(host.tree, { button: 0 });
  });
  assert.equal(host.loads(), 1);
});

for (const [rest, start] of [
  [
    "pointer",
    (link: Element) => fireEvent.pointerOver(link, { pointerType: "mouse" }),
  ],
  ["focus", (link: Element) => fireEvent.focusIn(link)],
] as const) {
  test(`in an embedded viewer a ${rest} that rests on a link of the tree for the rest time loads the screen behind the live page`, async (t) => {
    const host = await hostViewer(t);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await host.step(() => start(host.tree));
    await host.step(() => t.mock.timers.tick(INTENT_REST_MS - 1));
    assert.equal(host.loads(), 0);
    await host.step(() => t.mock.timers.tick(1));
    assert.equal(host.loads(), 1);
    const mount = host.mounts.find(({ url }) => url === page(DETAILS));
    assert.ok(mount);
    assert.equal(isStandby(mount.frame), true);
  });
}
