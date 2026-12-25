import assert from "node:assert/strict";
import { test } from "node:test";

import { forwardRef, memo } from "react";

import { createAuthoring } from "../packages/mokly/src/authoring/definitions.js";
import { AuthoringRuntime } from "../packages/mokly/src/authoring/runtime.js";
import { RegistryBridge } from "../packages/mokly/src/sidecar/registry-bridge.js";
import { StoryComponents } from "../packages/mokly/src/sidecar/story-components.js";

function loadModules(
  bridge: RegistryBridge,
  graph: string,
  modules: { module: string; values: Record<string, unknown> }[],
) {
  bridge.useModules(
    graph,
    new Map(
      modules.map(({ module, values }) => [
        module,
        { namespace: values, names: Object.keys(values) },
      ]),
    ),
  );
}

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
    loadModules(bridge, graph, [
      { module: "z.ts", values: { first: value } },
      { module: "icons.ts", values: { Z: value, Icons: nested } },
    ]);
  }
  bridge.register(left, { handle: "icons.mockup.ts#close" }, "app");
  assert.deepEqual(bridge.componentKeys("ui", right)[0], {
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
  loadModules(bridge, "app", [
    { module: "story.ts", values: { Primary: exported } },
  ]);
  bridge.register(four, { handle: "four" }, "app");
  assert.deepEqual(bridge.componentKeys("app", three)[0], {
    module: "story.ts",
    exportName: "Primary",
    members: ["meta", "input", "component"],
  });
  assert.deepEqual(bridge.componentKeys("app", inherited), []);
  assert.deepEqual(bridge.componentKeys("app", four), []);
  assert.deepEqual(bridge.get(four, "app"), { handle: "four" });
  assert.equal(bridge.get(four, "ui"), undefined);
});

test("finds the story component inside memo and forwardRef and keeps adapters graph local", () => {
  const bridge = new RegistryBridge();
  const Close = () => null;
  const storyComponent = memo(forwardRef(Close));
  const appAdapter = {};
  const uiAdapter = {};
  loadModules(bridge, "ui", [{ module: "icons.ts", values: { Close } }]);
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
  loadModules(bridge, "central", [
    { module: "a-central.ts", values: { Button: central } },
    { module: "z-shared.ts", values: { Button: central } },
  ]);
  loadModules(bridge, "app", [
    { module: "z-shared.ts", values: { Button: app } },
  ]);
  bridge.register(central, registration, "central");

  assert.equal(bridge.get(memo(forwardRef(app)), "app"), registration);
});

test("indexes both story graphs once during describe and keeps lookups free of new walks", () => {
  const bridge = new RegistryBridge();
  const stories = new StoryComponents(bridge);
  const appCard = () => null;
  const appBadge = () => null;
  const appLabel = () => null;
  const uiCard = () => null;
  const uiBadge = () => null;
  const uiLabel = () => null;
  let appWalks = 0;
  let uiWalks = 0;
  const walks: [number, number][] = [];
  loadModules(bridge, "app", [
    {
      module: "cards.ts",
      values: {
        Card: appCard,
        Badge: appBadge,
        get Unrelated() {
          appWalks++;
          walks.push([appWalks, uiWalks]);
          return null;
        },
      },
    },
    { module: "labels.ts", values: { Label: appLabel } },
  ]);
  loadModules(bridge, "ui", [
    { module: "cards.ts", values: { Card: uiCard, Badge: uiBadge } },
    {
      module: "labels.ts",
      values: {
        Label: uiLabel,
        get Unrelated() {
          uiWalks++;
          walks.push([appWalks, uiWalks]);
          return null;
        },
      },
    },
  ]);
  stories.register("app", memo(appCard), "card", true);
  stories.register("app", appBadge, "badge", true);
  stories.register("ui", uiLabel, "label", true);
  assert.deepEqual([appWalks, uiWalks], [0, 0]);

  assert.equal(stories.has("ui", uiCard), false);
  assert.equal(stories.has("app", appCard), true);
  assert.deepEqual([appWalks, uiWalks], [0, 0]);

  const records = stories.registrationInputs([]);
  assert.deepEqual(
    records.map(({ handle }) => handle),
    ["badge", "card", "label"],
  );
  assert.deepEqual(walks, [
    [1, 0],
    [1, 1],
  ]);
  assert.equal(stories.has("ui", uiCard), true);
  assert.equal(stories.has("ui", uiBadge), true);
  assert.deepEqual([appWalks, uiWalks], [1, 1]);

  assert.equal(stories.has("app", appLabel), true);
  assert.equal(stories.has("ui", uiCard), true);
  assert.equal(stories.has("app", appLabel), true);
  assert.deepEqual([appWalks, uiWalks], [1, 1]);
});

test("matches an alternate member path when earlier exports and aliases differ", () => {
  const bridge = new RegistryBridge();
  const left = {};
  const right = {};
  const leftGroup = { Close: left };
  loadModules(bridge, "central", [
    {
      module: "icons.ts",
      values: { A: left, Icons: { first: leftGroup, shared: leftGroup } },
    },
  ]);
  loadModules(bridge, "app", [
    {
      module: "icons.ts",
      values: { A: {}, Icons: { first: {}, shared: { Close: right } } },
    },
  ]);
  const registration = { handle: "button.mockup.ts#default" };
  bridge.register(left, registration, "central");
  assert.equal(bridge.get(right, "app"), registration);
});

test("uses a registration whose declaring paths do not reach another definition", () => {
  const bridge = new RegistryBridge();
  const pages = () => {
    const { definePage } = createAuthoring(new AuthoringRuntime(), "pages.ts");
    const input = { description: "", render: () => "" };
    return [
      definePage({ ...input, title: "First" }),
      definePage({ ...input, title: "Second" }),
    ] as const;
  };
  const [first, second] = pages();
  const [appFirst, appSecond] = pages();
  loadModules(bridge, "central", [
    { module: "pages.ts", values: { A: first, B: first, Z: second } },
  ]);
  loadModules(bridge, "app", [
    { module: "pages.ts", values: { A: appSecond, B: appFirst, Z: appSecond } },
  ]);
  const firstEntry = { handle: "first.mockup.ts#default" };
  const secondEntry = { handle: "second.mockup.ts#default" };
  bridge.register(first, firstEntry, "central");
  bridge.register(second, secondEntry, "central");
  assert.equal(bridge.get(appSecond, "app"), secondEntry);
  assert.equal(bridge.get(appFirst, "app"), firstEntry);
});

test("a split names the import that reaches any file of the two copies of a definition", () => {
  const app = "app/.storybook";
  const ui = "ui/.storybook";
  for (const [scenario, list, files] of [
    [
      "two files of each folder declare a copy, before the factory that creates it",
      { [app]: "app/a-list.ts", [ui]: "ui/a-list.ts" },
      {
        [app]: { defining: "app/factory.ts", declares: true },
        [ui]: { defining: "ui/factory.ts", declares: true },
      },
    ],
    [
      "the selected helpers create copies that a shared file declares",
      { [app]: "shared/list.ts", [ui]: "shared/list.ts" },
      {
        [app]: { defining: "app/selected.ts", declares: false },
        [ui]: { defining: "ui/selected.ts", declares: false },
      },
    ],
  ] as const) {
    const bridge = new RegistryBridge();
    const load = (graph: typeof app | typeof ui) => {
      const { defining, declares } = files[graph];
      const target = graph === app ? "app/selected.ts" : "ui/selected.ts";
      const runtime = new AuthoringRuntime();
      const page = createAuthoring(runtime, defining, defining).definePage({
        title: "Page",
        description: "",
        render: () => "",
      });
      loadModules(bridge, graph, [
        { module: list[graph], values: { pages: { page } } },
        { module: target, values: declares ? { page } : {} },
      ]);
      const importer = list[graph];
      bridge.imports(graph, [
        ...(declares
          ? [
              {
                importer,
                specifier: "#factory",
                target: defining,
                file: defining,
              },
            ]
          : []),
        { importer, specifier: "#page", target, file: target },
      ]);
      return page;
    };
    const copy = load(app);
    bridge.register(load(ui), { handle: "page.mockup.ts#default" }, ui);
    assert.equal(bridge.get(copy, app), undefined, scenario);
    assert.equal(
      bridge.split(app, copy),
      '; the import "#page" gives "app/selected.ts" in the Storybook folder "app/.storybook" and "ui/selected.ts" in "ui/.storybook"',
      scenario,
    );
  }
});
