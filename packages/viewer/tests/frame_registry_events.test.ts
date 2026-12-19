/**
 * The delivery of a frame's events to the listeners of the shell's
 * registry: each listener at an event's arrival hears the event once, also
 * when an earlier listener adds or removes a listener or throws, and the
 * first failure leaves `emit` after the last listener.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { FrameEvent } from "@mokly/frame";

import { addFrame, elementRegistry } from "./frame_elements_fixture.js";

test("each listener at an event's arrival hears it once, and a listener that throws stops no other one", () => {
  const { registry } = elementRegistry();
  const { session } = addFrame(registry);
  const hover: FrameEvent = { type: "hover", key: null, boxes: [] };
  const heard: string[] = [];
  const failures = [new Error("first"), new Error("second")];
  let first = true;
  let removeLast = () => {};
  // At the first event, the first listener adds a listener, removes the
  // last one, and throws, and the second listener throws too.
  registry.subscribeEvents(() => {
    heard.push("first");
    if (!first) return;
    registry.subscribeEvents(() => heard.push("added"));
    removeLast();
    throw failures[0];
  });
  registry.subscribeEvents(() => {
    heard.push("second");
    if (!first) return;
    first = false;
    throw failures[1];
  });
  registry.subscribeEvents(() => heard.push("third"));
  removeLast = registry.subscribeEvents(() => heard.push("removed"));

  assert.throws(
    () => registry.emit(session, hover),
    (error) => error === failures[0],
  );
  assert.deepEqual(heard, ["first", "second", "third"]);
  registry.emit(session, hover);
  assert.deepEqual(heard.slice(3), ["first", "second", "third", "added"]);
});
