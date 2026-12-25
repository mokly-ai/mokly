import assert from "node:assert/strict";
import test from "node:test";

import { Component, type ReactNode } from "react";

import { StoryClassRenders } from "../packages/mokly/src/sidecar/story-class-renders.js";

class Plain extends Component {}

/** Attach the hook as the private field of a compiled class does. */
function attached(define: (instance: object) => void, type = Plain) {
  const instance = new type({}) as Component<Record<string, unknown>> & {
    render: () => ReactNode;
  };
  define(instance);
  new StoryClassRenders().attach(instance, () => ({
    props: {},
    run: (body) => body(),
    finish: (output) => ["use", output],
  }));
  return instance;
}

test("a render that is writable but not configurable records its use", () => {
  const instance = attached((target) =>
    Object.defineProperty(target, "render", {
      value: () => "own",
      writable: true,
    }),
  );
  assert.deepEqual(instance.render(), ["use", "own"]);
});

test("a read-only render records its use and stays read-only", () => {
  const instance = attached((target) =>
    Object.defineProperty(target, "render", {
      value: () => "own",
      configurable: true,
    }),
  );
  assert.throws(() => {
    instance.render = () => "assigned";
  }, TypeError);
  assert.deepEqual(instance.render(), ["use", "own"]);
});

test("an inherited render accessor without a function keeps its setter", () => {
  class Accessor extends Plain {
    stored?: () => ReactNode;
  }
  Object.defineProperty(Accessor.prototype, "render", {
    get(this: Accessor) {
      return this.stored;
    },
    set(this: Accessor, value: () => ReactNode) {
      this.stored = () => ["set", value()];
    },
  });
  const instance = attached(() => {}, Accessor);
  instance.render = () => "assigned";
  assert.deepEqual(instance.render(), ["set", "assigned"]);
});

test("a hooked render called through a proxy of its instance records one use", () => {
  const instance = attached((target) => {
    Object.assign(target, { render: () => "own" });
  });
  instance.render = instance.render.bind(instance);
  assert.deepEqual(new Proxy(instance, {}).render(), ["use", "own"]);
});
