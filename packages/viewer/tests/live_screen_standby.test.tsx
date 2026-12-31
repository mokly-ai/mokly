/**
 * The standby of a live screen's frame. On another origin, a press on a
 * screen's link loads the next screen's live document behind the live page,
 * with the adapter's live opening. At the click, that element becomes the
 * frame's element with no new load, and its live screen starts.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, within } from "@testing-library/react";

import type { CatalogueReadModel } from "@mokly/model";

import { page, standbyShell } from "./standby_fixture.js";

const DETAILS = "product/browse/details";
const HOME = "product/browse/home";
const LIVE_SANDBOX = "allow-same-origin allow-scripts allow-forms";
const STATIC_SANDBOX = "allow-same-origin allow-scripts";

/** Give every view of the index the live marker. */
function markLive(raw: CatalogueReadModel) {
  for (const entry of raw.screens)
    for (const view of entry.views ?? []) view.live = true;
}

test("on another origin a live screen's standby opens live, and the click takes it with no new load and starts it", async (t) => {
  const shell = await standbyShell(t, { opening: true, editIndex: markLive });
  // The desktop documents that opened live, in order.
  const live = () =>
    shell.liveOpenings.filter((url) => url.endsWith(".desktop.html"));
  assert.deepEqual(live(), [page(HOME)]);
  assert.deepEqual(shell.mountOf(HOME).calls, ["startLive"]);

  await shell.press(DETAILS);
  const standby = shell.elements()[1]!;
  assert.equal(standby.getAttribute("sandbox"), LIVE_SANDBOX);
  assert.deepEqual(live(), [page(HOME), page(DETAILS)]);
  await shell.paint(DETAILS);
  const count = shell.loads(DETAILS);
  // The standby does not start while the reader cannot see it.
  assert.deepEqual(shell.mountOf(DETAILS).calls, []);

  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), standby);
  assert.equal(standby.getAttribute("sandbox"), LIVE_SANDBOX);
  assert.equal(shell.loads(DETAILS), count);
  assert.deepEqual(live(), [page(HOME), page(DETAILS)]);
  assert.deepEqual(shell.mountOf(DETAILS).calls, ["startLive"]);
});

test("a live standby is not taken when the click lands on a static canvas, which loads the static document", async (t) => {
  const shell = await standbyShell(t, { opening: true, editIndex: markLive });
  await shell.press(DETAILS);
  await shell.paint(DETAILS);
  const standby = shell.elements()[1]!;
  const count = shell.loads(DETAILS);
  await shell.step(() => {
    fireEvent.click(
      within(shell.container).getByRole("tab", { name: "Inspect" }),
    );
  });
  await shell.go(`/view/${DETAILS}/`);
  assert.notEqual(shell.frame(), standby);
  assert.equal(shell.frame()?.getAttribute("sandbox"), STATIC_SANDBOX);
  assert.equal(shell.loads(DETAILS), count + 1);
});
