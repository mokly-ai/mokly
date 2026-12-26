/**
 * A standby stays apart from the shell until the switch. The shell calls no
 * method of its mounted document, so Inspect, the layers, picks, and
 * highlights never reach it. It counts for no late note and adds no history
 * entry. After the switch it is the frame, and each of those reaches it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent } from "@testing-library/react";

import { LATE_FRAME_DELAY_MS } from "../src/shell/frame_late.js";

import { standbyShell } from "./standby_fixture.js";

const DETAILS = "product/browse/details";

test("with Inspect open the shell calls no method of a standby's document before the switch, and inspects it after the switch", async (t) => {
  const shell = await standbyShell(t);
  const home = shell.mountOf("product/browse/home");
  const tab = [
    ...shell.container.querySelectorAll<HTMLElement>('[role="tab"]'),
  ].find((element) => element.textContent?.trim() === "Inspect");
  assert.ok(tab);
  await shell.step(() => {
    fireEvent.click(tab);
  });
  assert.ok(home.calls.includes("inspect"));
  await shell.press(DETAILS);
  const mount = shell.mountOf(DETAILS);
  await shell.paint(DETAILS);
  await shell.step(() => {
    fireEvent.pointerOver(shell.frame()!, { pointerType: "mouse" });
  });
  assert.equal(mount.calls.length, 0);

  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), mount.frame);
  assert.ok(mount.calls.includes("inspect"));
});

test("a standby that loads past the late delay gives no late note, and after the switch the frame is late one delay after the click", async (t) => {
  const shell = await standbyShell(t, { fakeTimers: true });
  const tick = (ms: number) => shell.step(() => t.mock.timers.tick(ms));
  const late = () =>
    shell.container.querySelector<HTMLElement>(
      '[data-mokly-stage] figure[data-canvas-frame="desktop"]',
    )?.dataset.late ?? null;
  await shell.press(DETAILS);
  await tick(LATE_FRAME_DELAY_MS * 2);
  assert.equal(late(), null);
  assert.equal(
    shell.container.textContent?.includes("Loading preview…"),
    false,
  );

  await shell.go(`/view/${DETAILS}/`);
  assert.equal(shell.frame(), shell.mountOf(DETAILS).frame);
  await tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(late(), null);
  await tick(1);
  assert.notEqual(late(), null);
});

test("a standby adds no history entry, and the click adds one", async (t) => {
  const shell = await standbyShell(t);
  const length = window.history.length;
  await shell.press(DETAILS);
  await shell.paint(DETAILS);
  assert.equal(window.history.length, length);
  assert.equal(window.location.pathname, "/view/product/browse/home/");

  await shell.go(`/view/${DETAILS}/`);
  assert.equal(window.history.length, length + 1);
});
