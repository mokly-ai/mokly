import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../tests/helpers/dom_assertions";
import type { Build } from "../../api/types";
import { BuildTime } from "../../viewer/build-time";

import { build } from "./build-fixtures";

/** The fixture build's `startedAt`, as a clock reading. */
const started = Date.parse("2026-09-15T16:30:05Z");

/**
 * Put the test on a fake clock 1:42 into the fixture build, and count the
 * intervals that are set and not yet cleared.
 */
function liveIntervals(t: TestContext): () => number {
  t.mock.timers.enable({
    apis: ["setInterval", "Date"],
    now: started + 102_000,
  });
  const live = new Set<unknown>();
  const set = globalThis.setInterval;
  const clear = globalThis.clearInterval;
  t.mock.method(
    globalThis,
    "setInterval",
    (...args: Parameters<typeof setInterval>) => {
      const id = set(...args);
      live.add(id);
      return id;
    },
  );
  t.mock.method(
    globalThis,
    "clearInterval",
    (id: Parameters<typeof clearInterval>[0]) => {
      live.delete(id);
      clear(id);
    },
  );
  return () => live.size;
}

/** The card's time, rendered on its own. */
function time(subject: Build) {
  return createElement(BuildTime, { build: subject });
}

test("a working build's time ticks, and stops once the build ends", (t) => {
  const intervals = liveIntervals(t);
  const view = render(time(build({ state: "running" })));
  const shown = () => view.container.querySelector("time");
  assert.equal(shown()?.textContent, "1:42");
  assert.equal(shown()?.getAttribute("datetime"), "PT102S");
  assert.equal(intervals(), 1);

  // The time moves on each second, not every other one.
  act(() => t.mock.timers.tick(1_000));
  assert.equal(shown()?.textContent, "1:43");
  act(() => t.mock.timers.tick(1_000));
  assert.equal(shown()?.textContent, "1:44");

  view.rerender(
    time(build({ state: "published", finishedAt: "2026-09-15T16:32:19Z" })),
  );
  assert.equal(shown()?.textContent, "2:14");
  assert.equal(intervals(), 0);
  act(() => t.mock.timers.tick(5_000));
  assert.equal(shown()?.textContent, "2:14");
});

test("a working build's timer stops when the card unmounts", (t) => {
  const intervals = liveIntervals(t);
  const view = render(time(build({ state: "running" })));
  assert.equal(intervals(), 1);
  view.unmount();
  assert.equal(intervals(), 0);
});

test("a build no worker started shows no time and starts no timer", (t) => {
  const intervals = liveIntervals(t);
  const view = render(time(build({ state: "queued", startedAt: null })));
  assertSameElement(view.container.querySelector("time"), null);
  assert.equal(view.container.textContent, "");
  assert.equal(intervals(), 0);

  // A read that names the start shows the time at once and starts the timer.
  view.rerender(time(build({ state: "running" })));
  assert.equal(view.container.querySelector("time")?.textContent, "1:42");
  assert.equal(intervals(), 1);
});
