/**
 * A standby stays apart from the shell until the switch. The shell calls no
 * method of its mounted document, so Inspect, the layers, picks, markers,
 * and highlights never reach it, also those of a host, and no event of the
 * viewer names it. It counts for no late note and adds no history
 * entry. After the switch it is the frame, and each of those reaches it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent } from "@testing-library/react";

import { assertNotSameElement } from "../../../tests/helpers/dom_assertions.js";
import { LATE_FRAME_DELAY_MS } from "../src/shell/frame_late.js";

import { isStandby, page, standbyShell } from "./standby_fixture.js";
import { standbyViewer } from "./standby_viewer_fixture.js";

const DETAILS = "product/browse/details";
const HOME = "product/browse/home";

test("with Inspect open the shell calls no method of a standby's document before the switch, and inspects it after the switch", async (t) => {
  const shell = await standbyShell(t);
  const home = shell.mountOf(HOME);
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

test("in an embedded viewer a host's pick, markers and highlight never reach a standby, no viewer event names it, and focus never moves into it", async (t) => {
  const events: unknown[][] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) =>
      void events.push([name, ...args]);
  const instance = {
    screenPath: DETAILS,
    viewport: "desktop",
    colorScheme: "light",
    key: "details-key",
  } as const;
  const host = await standbyViewer(t, {
    markers: [{ id: "details", instance, content: "Mark" }],
    onInstanceClick: record("click"),
    onInstanceHover: record("hover"),
    onMarkerChange: record("markers"),
    onPickEnd: record("pickEnd"),
    onPickStart: record("pickStart"),
    onScreenNavigate: record("navigate"),
    onSelectionChange: record("selection"),
  });
  const before = events.length;
  await host.step(() => {
    fireEvent.pointerDown(host.tree, { button: 0 });
  });
  const mount = host.mounts.find(({ url }) => url === page(DETAILS));
  assert.ok(mount);
  assert.equal(isStandby(mount.frame), true);
  await host.step(() => mount.resolve());
  // The viewer finds no instance of the standby's screen to highlight.
  await host.step(() =>
    assert.rejects(host.handle().highlightInstances([instance]), {
      message: "This instance is unavailable in the current view.",
    }),
  );
  await host.step(() => void host.handle().startPick());
  await host.step(() =>
    mount.send({ type: "hover", key: instance.key, boxes: [] }),
  );
  await host.step(() =>
    mount.send({ type: "click", key: instance.key, boxes: [] }),
  );
  assert.deepEqual(mount.calls, []);
  assert.equal(mount.listeners, 0);
  const since = events.slice(before);
  // The pick reaches the live page, and no marker change, instance event,
  // selection, or navigation follows the press.
  assert.ok(
    host.mounts
      .find(({ url }) => url === page(HOME))
      ?.calls.includes("highlight"),
  );
  assert.deepEqual(
    since.filter(([name]) => name !== "pickStart"),
    [],
  );
  assertNotSameElement(document.activeElement, mount.frame);
});
