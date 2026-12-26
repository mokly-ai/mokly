/**
 * The end of a standby that a switch does not take. A switch to the screen
 * that waits at another address, such as a fragment of its page, loads that
 * address in a new element: the standby's mount ends with its element, and
 * the frame's place for a standby is free for the next intent.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { flush } from "./data_fakes.js";
import { press } from "./shell_command_fixture.js";
import { isStandby, page, standbyShell } from "./standby_fixture.js";

const HOME = "product/browse/home";
const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";

/** Step through history to `href`, as Forward to that entry does. */
async function historyStep(href: string) {
  await act(async () => {
    window.history.pushState(null, "", href);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await flush();
  });
}

for (const outgoing of ["has not painted", "failed"] as const) {
  test(`a switch to a fragment of the screen that waits, from a page that ${outgoing}, ends the standby's mount, loads that address, and frees the frame for the next intent`, async (t) => {
    const shell = await standbyShell(t, {
      lateResults: true,
      painted: outgoing !== "has not painted",
    });
    if (outgoing === "failed") {
      await shell.go(`/view/${EMPTY}/`);
      await shell.step(() => shell.mountOf(EMPTY).reject(new Error("failed")));
      await shell.step(flush);
      assert.equal(shell.elements().length, 1);
    }
    await shell.press(DETAILS);
    const standby = shell.mountOf(DETAILS);
    assert.equal(isStandby(standby.frame), true);

    await historyStep(`/view/${DETAILS}/?fragment=section&viewport=desktop`);
    assert.equal(window.location.search, "?fragment=section&viewport=desktop");
    assert.equal(standby.aborted(), true);
    assert.equal(standby.frame.isConnected, false);
    await shell.step(() => standby.resolve());
    await shell.step(flush);
    assert.equal(standby.disposed, true);
    const live = shell.mounts.findLast(
      ({ url }) => url === `${page(DETAILS)}#section`,
    );
    assert.ok(live);
    assertSameElement(shell.frame(), live.frame);

    await shell.press(HOME);
    const next = shell.mountOf(HOME);
    assert.equal(isStandby(next.frame), true);
    assert.equal(shell.elements().length, 2);
  });
}

test("a standby that fails in one frame ends in that frame only: the other frame keeps its standby, a later press loads neither again, and the click takes the standby that stays", async (t) => {
  const shell = await standbyShell(t, { viewport: "both" });
  await shell.step(() => shell.mountOf(HOME, "mobile").resolve());
  await shell.step(flush);
  await shell.nextFrame();
  await shell.nextFrame();
  await shell.press(DETAILS);
  const desktop = shell.mountOf(DETAILS);
  const mobile = shell.mountOf(DETAILS, "mobile");
  assert.equal(isStandby(desktop.frame), true);
  assert.equal(isStandby(mobile.frame), true);

  await shell.step(() => mobile.reject(new Error("failed")));
  await shell.step(flush);
  assert.equal(mobile.frame.isConnected, false);
  assert.equal(desktop.aborted(), false);
  assert.equal(desktop.frame.isConnected, true);
  await shell.paint(DETAILS);

  const loads = (viewport: string) =>
    shell.mounts.filter(({ url }) => url === page(DETAILS, viewport)).length;
  // The key sheet opens and closes, so each frame renders again.
  await shell.step(() => {
    press("?", { shiftKey: true, code: "Slash" });
  });
  const sheet = document.querySelector("dialog");
  assert.ok(sheet);
  await shell.step(() => {
    fireEvent(sheet, new Event("cancel"));
  });
  await shell.press(DETAILS);
  assert.equal(loads("desktop"), 1);
  assert.equal(loads("mobile"), 1);

  await shell.go(`/view/${DETAILS}/`);
  assertSameElement(shell.frame(), desktop.frame);
  assert.equal(desktop.disposed, false);
  assert.equal(loads("desktop"), 1);
  assert.equal(loads("mobile"), 2);
  assertSameElement(
    shell.frame("mobile"),
    shell.mountOf(DETAILS, "mobile").frame,
  );
});
