import assert from "node:assert/strict";
import test from "node:test";

import { forwardRef, memo } from "react";

import { RegistryBridge } from "../packages/mokly/src/sidecar/registry-bridge.js";
import { StoryComponents } from "../packages/mokly/src/sidecar/story-components.js";

test("matches only containing wrapper chains in the local and foreign graph", async (context) => {
  function components() {
    const Inner = () => null;
    const Body = () => null;
    const Shared = () => null;
    return {
      Inner,
      Outer: memo(forwardRef(Inner)),
      Body,
      Nested: memo(forwardRef(Body)),
      MemoSibling: memo(Shared),
      RefSibling: forwardRef(Shared),
    };
  }
  const bridge = new RegistryBridge();
  const stories = new StoryComponents(bridge);
  const app = components();
  const ui = components();
  for (const [graph, namespace] of [
    ["app", app],
    ["ui", ui],
  ] as const)
    bridge.useModules(
      graph,
      new Map([["views.ts", { namespace, names: Object.keys(namespace) }]]),
    );
  stories.register("app", app.Nested, "nested", true);
  stories.register("app", app.Inner, "inner", true);
  stories.register("app", app.MemoSibling, "sibling", true);
  stories.registrationInputs([]);
  stories.bind({
    nested: { path: "nested", title: "Nested" },
    inner: { path: "inner", title: "Inner" },
    sibling: { path: "sibling", title: "Sibling" },
  });
  for (const [graph, types] of [
    ["app", app],
    ["ui", ui],
  ] as const) {
    await context.test(
      `${graph} matches the body of a two-level registration`,
      () => {
        assert.deepEqual(stories.entry(graph, types.Body, undefined), {
          path: "nested",
          contentSlots: true,
        });
      },
    );
    await context.test(
      `${graph} matches two-level JSX wrapping a registered body`,
      () => {
        assert.deepEqual(stories.entry(graph, types.Outer, undefined), {
          path: "inner",
          contentSlots: true,
        });
      },
    );
    await context.test(
      `${graph} excludes a sibling wrapper of the same body`,
      () => {
        assert.equal(stories.has(graph, types.RefSibling), false);
      },
    );
  }
});

test("story wrapper lookup stops at accessor properties and proxies", () => {
  const Body = () => null;
  let reads = 0;
  const Getter = {
    $$typeof: Symbol.for("react.memo"),
    get type() {
      reads++;
      return Body;
    },
  };
  const Proxied = new Proxy(memo(Body), {});
  const stories = new StoryComponents(new RegistryBridge());
  stories.register("", Getter, "getter", true);
  stories.register("", Proxied, "proxied", true);
  assert.deepEqual(
    [
      stories.has("", Getter),
      stories.has("", Proxied),
      stories.has("", Body),
      reads,
    ],
    [true, true, false, 0],
  );
});
