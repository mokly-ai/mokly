import assert from "node:assert/strict";
import { test } from "node:test";

import { forwardRef, memo } from "react";

import { RegistryBridge } from "../packages/mokly/src/sidecar/registry-bridge.js";

test("matches graph copies through declaring exports and own data properties", () => {
  const bridge = new RegistryBridge();
  const left = { name: "left" };
  const right = { name: "right" };
  let getterReads = 0;
  for (const [graph, value] of [
    ["app", left],
    ["ui", right],
  ] as const) {
    const nested = {
      z: value,
      get a() {
        getterReads += 1;
        return value;
      },
      b: { c: value },
    };
    bridge.index(graph, [
      { module: "z.ts", values: { first: value } },
      { module: "icons.ts", values: { Z: value, Icons: nested } },
    ]);
  }
  bridge.register(left, { handle: "icons.mockup.ts#close" }, "app");
  assert.deepEqual(bridge.key("ui", right), {
    module: "icons.ts",
    exportName: "Icons",
    members: ["b", "c"],
  });
  assert.deepEqual(bridge.get(right, "ui"), {
    handle: "icons.mockup.ts#close",
  });
  assert.equal(getterReads, 0);
});

test("keeps values without own paths of at most three properties in their own graph", () => {
  const bridge = new RegistryBridge();
  const three = {};
  const four = {};
  const inherited = {};
  const exported = { meta: { input: { component: three, extra: { four } } } };
  const cycle = { root: exported };
  Object.setPrototypeOf(exported, { inherited });
  Object.assign(exported, { cycle });
  bridge.index("app", [{ module: "story.ts", values: { Primary: exported } }]);
  bridge.register(four, { handle: "four" }, "app");
  assert.deepEqual(bridge.key("app", three), {
    module: "story.ts",
    exportName: "Primary",
    members: ["meta", "input", "component"],
  });
  assert.equal(bridge.key("app", inherited), undefined);
  assert.equal(bridge.key("app", four), undefined);
  assert.deepEqual(bridge.get(four, "app"), { handle: "four" });
  assert.equal(bridge.get(four, "ui"), undefined);
});

test("finds the story component inside memo and forwardRef and keeps adapters graph local", () => {
  const bridge = new RegistryBridge();
  const Close = () => null;
  const storyComponent = memo(forwardRef(Close));
  const appAdapter = {};
  const uiAdapter = {};
  bridge.index("ui", [{ module: "icons.ts", values: { Close } }]);
  bridge.styleAdapters("app").native = appAdapter;
  bridge.styleAdapters("ui").native = uiAdapter;
  assert.deepEqual(bridge.componentKeys("ui", storyComponent), [
    { module: "icons.ts", exportName: "Close", members: [] },
  ]);
  assert.equal(bridge.styleAdapters("app").native, appAdapter);
  assert.equal(bridge.styleAdapters("ui").native, uiAdapter);
});

test("matches a story component by a shared declaring path inside React wrappers", () => {
  const bridge = new RegistryBridge();
  const central = () => null;
  const app = () => null;
  const registration = { handle: "button.mockup.ts#default", path: "button" };
  bridge.index("central", [
    { module: "a-central.ts", values: { Button: central } },
    { module: "z-shared.ts", values: { Button: central } },
  ]);
  bridge.index("app", [{ module: "z-shared.ts", values: { Button: app } }]);
  bridge.register(central, registration, "central");

  assert.equal(bridge.get(memo(forwardRef(app)), "app"), registration);
});
