/**
 * The intent that starts a standby. A pointer that rests on a screen's link
 * for `INTENT_REST_MS`, focus that rests there as long, or a press of the
 * main button with no modifier loads the screen's page behind the live
 * page. A pointer that crosses links on its way, a touch that only passes,
 * a press with a modifier or another button, and a link outside the shell
 * load nothing.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent } from "@testing-library/react";

import { INTENT_REST_MS } from "../src/shell/standby_intent.js";

import { standbyShell } from "./standby_fixture.js";

const DETAILS = "product/browse/details";
const EMPTY = "product/browse/home/empty";
const ACTION = "components/action";

/** The standby shell on the test's mock timers. */
async function intentShell(t: Parameters<typeof standbyShell>[0]) {
  const shell = await standbyShell(t, { fakeTimers: true });
  const count = shell.mounts.length;
  return {
    ...shell,
    /** How many mounts started after the home page painted. */
    started: () => shell.mounts.length - count,
    tick: (ms: number) => shell.step(() => t.mock.timers.tick(ms)),
    over: (path: string, pointerType = "mouse") =>
      shell.step(() => {
        fireEvent.pointerOver(shell.link(path), { pointerType });
      }),
    out: (path: string, to: Element = document.body) =>
      shell.step(() => {
        fireEvent.pointerOut(shell.link(path), {
          pointerType: "mouse",
          relatedTarget: to,
        });
      }),
  };
}

test("a pointer that rests on a screen's link for the rest time loads that screen, and not before", async (t) => {
  const shell = await intentShell(t);
  await shell.over(DETAILS);
  await shell.tick(INTENT_REST_MS - 1);
  assert.equal(shell.loads(DETAILS), 0);
  await shell.tick(1);
  assert.equal(shell.loads(DETAILS), 1);
  assert.equal(shell.started(), 1);
});

test("a pointer that leaves the link before the rest time loads nothing", async (t) => {
  const shell = await intentShell(t);
  await shell.over(DETAILS);
  await shell.tick(INTENT_REST_MS - 1);
  await shell.out(DETAILS);
  await shell.tick(INTENT_REST_MS);
  assert.equal(shell.started(), 0);
});

test("a pointer that moves inside the link keeps its rest", async (t) => {
  const shell = await intentShell(t);
  const link = shell.link(DETAILS);
  const child = link.firstElementChild ?? link;
  await shell.over(DETAILS);
  await shell.tick(INTENT_REST_MS - 1);
  await shell.step(() => {
    fireEvent.pointerOut(link, { pointerType: "mouse", relatedTarget: child });
    fireEvent.pointerOver(child, { pointerType: "mouse" });
  });
  await shell.tick(1);
  assert.equal(shell.loads(DETAILS), 1);
});

test("a pointer that crosses a list of links loads none of them", async (t) => {
  const shell = await intentShell(t);
  const crossed = [EMPTY, ACTION, DETAILS];
  for (const [index, path] of crossed.entries()) {
    const next = crossed[index + 1];
    await shell.over(path);
    await shell.tick(INTENT_REST_MS / 2);
    await shell.out(path, next ? shell.link(next) : document.body);
  }
  await shell.tick(INTENT_REST_MS * 2);
  assert.equal(shell.started(), 0);
});

test("a rest on another link ends the rest on the last link, also with no leave between them", async (t) => {
  const shell = await intentShell(t);
  await shell.over(EMPTY);
  await shell.tick(INTENT_REST_MS / 2);
  await shell.over(DETAILS);
  await shell.tick(INTENT_REST_MS - 1);
  assert.equal(shell.started(), 0);
  await shell.tick(1);
  assert.equal(shell.loads(DETAILS), 1);
  assert.equal(shell.started(), 1);
});

test("a touch that passes over a link loads nothing, and a touch press loads at once", async (t) => {
  const shell = await intentShell(t);
  await shell.over(DETAILS, "touch");
  await shell.tick(INTENT_REST_MS * 2);
  assert.equal(shell.started(), 0);
  await shell.press(DETAILS, { pointerType: "touch" });
  assert.equal(shell.loads(DETAILS), 1);
});

test("focus that rests on a screen's link for the rest time loads that screen, and focus that leaves first loads nothing", async (t) => {
  const shell = await intentShell(t);
  await shell.step(() => {
    fireEvent.focusIn(shell.link(EMPTY));
  });
  await shell.tick(INTENT_REST_MS - 1);
  await shell.step(() => {
    fireEvent.focusOut(shell.link(EMPTY), {
      relatedTarget: shell.link(DETAILS),
    });
    fireEvent.focusIn(shell.link(DETAILS));
  });
  await shell.tick(INTENT_REST_MS - 1);
  assert.equal(shell.started(), 0);
  await shell.tick(1);
  assert.equal(shell.loads(DETAILS), 1);
  assert.equal(shell.started(), 1);
});

test("a press of the main button loads the screen at once", async (t) => {
  const shell = await intentShell(t);
  await shell.press(DETAILS);
  assert.equal(shell.loads(DETAILS), 1);
});

test("a press with a modifier key or another button loads nothing", async (t) => {
  const shell = await intentShell(t);
  for (const init of [
    { altKey: true },
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { button: 1 },
    { button: 2 },
  ])
    await shell.press(DETAILS, init);
  await shell.tick(INTENT_REST_MS * 2);
  assert.equal(shell.started(), 0);
});

test("a link to the shown screen loads nothing", async (t) => {
  const shell = await intentShell(t);
  await shell.press("product/browse/home");
  await shell.over("product/browse/home");
  await shell.tick(INTENT_REST_MS * 2);
  assert.equal(shell.started(), 0);
});

test("a link of the page outside the shell loads nothing", async (t) => {
  const shell = await intentShell(t);
  const outside = document.createElement("a");
  outside.href = `/view/${DETAILS}/`;
  document.body.append(outside);
  t.after(() => outside.remove());
  await shell.step(() => {
    fireEvent.pointerOver(outside, { pointerType: "mouse" });
    fireEvent.focusIn(outside);
    fireEvent.pointerDown(outside, { button: 0 });
  });
  await shell.tick(INTENT_REST_MS * 2);
  assert.equal(shell.started(), 0);
});
