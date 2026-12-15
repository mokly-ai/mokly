/**
 * A highlight call publishes its matches after each frame turns its own
 * highlight mode off, and a frame can list its layers again during that wait.
 * The call then publishes the match of each frame's latest list.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import {
  outlines,
  pageMount,
  replaced,
  settle,
} from "./frame_element_page_fixture.js";

/**
 * A viewer of one frame whose page puts an equal `main` in place, 40 pixels
 * to the right, while the frame turns its highlight mode off once the test
 * arms it. The frame lists the new layers before the mode request answers.
 */
async function replacedDuringClear(t: TestContext) {
  const { mounted, page } = pageMount();
  const clear = { armed: false };
  let listAgain = (): void => undefined;
  mounted.highlight = async (_keys, mode) => {
    if (mode !== "off" || !clear.armed) return;
    clear.armed = false;
    page.layers = replaced;
    listAgain();
    await flush();
  };
  const host = await elementHost(t, { mounted });
  listAgain = () => host.emit({ type: "layers" });
  return { clear, host, page };
}

test("a highlight call publishes the match of the list that its frame gives while the highlight modes turn off", async (t) => {
  const { clear, host, page } = await replacedDuringClear(t);
  clear.armed = true;
  // The highlight as the call publishes it, before a later match can move it.
  let published: object | undefined;
  await act(() =>
    host
      .handle()
      .highlightElements([host.element])
      .then(() => {
        published = {
          outlines: outlines(host.rendered.container),
          reads: [...page.reads],
        };
      }),
  );
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(published, {
    outlines: { desktop: ["60"] },
    reads: [[1], [5]],
  });
  assert.deepEqual(host.errors, []);
});

test("a highlight call that replaces a shown highlight follows the list that settles while the highlight modes turn off", async (t) => {
  const { clear, host } = await replacedDuringClear(t);
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  const shown = outlines(host.rendered.container);
  clear.armed = true;
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  const replacedShown = outlines(host.rendered.container);
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(shown, { desktop: ["20"] });
  assert.deepEqual(replacedShown, { desktop: ["60"] });
  assert.deepEqual(host.errors, []);
});
