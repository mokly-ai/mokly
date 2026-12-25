import assert from "node:assert/strict";
import { test } from "node:test";

import { createAuthoring } from "../packages/mokly/src/authoring/definitions.js";
import { AuthoringRuntime } from "../packages/mokly/src/authoring/runtime.js";
import { RegistryBridge } from "../packages/mokly/src/sidecar/registry-bridge.js";

const app = "app/.storybook";
const ui = "ui/.storybook";

function page(defining: string) {
  return createAuthoring(new AuthoringRuntime(), defining, defining).definePage(
    { title: "Page", description: "", render: () => "" },
  );
}

/** Loads `modules` in `graph`, whose shared index imports each file of `imports`. */
function load(
  bridge: RegistryBridge,
  graph: string,
  modules: Record<string, Record<string, unknown>>,
  imports: Record<string, string>,
) {
  bridge.useModules(
    graph,
    new Map(
      Object.entries(modules).map(([module, namespace]) => [
        module,
        { namespace, names: Object.keys(namespace) },
      ]),
    ),
  );
  bridge.imports(
    graph,
    Object.entries(imports).map(([specifier, target]) => ({
      importer: "shared/index.ts",
      specifier,
      target,
      file: target,
    })),
  );
}

const clause = (specifier: string, from: string, to: string) =>
  `; the import "${specifier}" gives "${from}" in the Storybook folder "${app}" and "${to}" in "${ui}"`;

test("a split names the import of a declaring file before the import of the defining factory", () => {
  const bridge = new RegistryBridge();
  const [copy, registered] = ["app", "ui"].map((folder) => {
    const value = page(`${folder}/factory.ts`);
    load(
      bridge,
      folder === "app" ? app : ui,
      {
        [`${folder}/a-list.ts`]: { pages: { value } },
        [`${folder}/selected.ts`]: { value },
      },
      {
        "#factory": `${folder}/factory.ts`,
        "#page": `${folder}/selected.ts`,
      },
    );
    return value;
  });
  bridge.register(registered!, { handle: "page.mockup.ts#default" }, ui);
  assert.equal(bridge.get(copy, app), undefined);
  assert.equal(
    bridge.split(app, copy),
    clause("#page", "app/selected.ts", "ui/selected.ts"),
  );
});

test("a split names the import of the helpers that create copies in a shared file", () => {
  const bridge = new RegistryBridge();
  const [copy, registered] = ["app", "ui"].map((folder) => {
    const value = page(`${folder}/helper.ts`);
    load(
      bridge,
      folder === "app" ? app : ui,
      { "shared/list.ts": { pages: { value } } },
      { "#helper": `${folder}/helper.ts` },
    );
    return value;
  });
  bridge.register(registered!, { handle: "page.mockup.ts#default" }, ui);
  assert.equal(bridge.get(copy, app), undefined);
  assert.equal(
    bridge.split(app, copy),
    clause("#helper", "app/helper.ts", "ui/helper.ts"),
  );
});

test("a split names the import of the defining file that reaches the first registered definition", () => {
  const bridge = new RegistryBridge();
  const copy = page("app/page.ts");
  const first = page("ui/z.ts");
  const second = page("ui/a.ts");
  load(
    bridge,
    app,
    { "app/a-list.ts": { pages: { copy } }, "app/page.ts": { copy } },
    { "#list": "app/a-list.ts", "#a": "app/page.ts", "#z": "app/page.ts" },
  );
  load(
    bridge,
    ui,
    { "ui/a.ts": { second }, "ui/z.ts": { first } },
    { "#list": "ui/a.ts", "#a": "ui/a.ts", "#z": "ui/z.ts" },
  );
  bridge.register(first, { handle: "page.mockup.ts#first" }, ui);
  bridge.register(second, { handle: "page.mockup.ts#second" }, ui);
  assert.equal(bridge.split(app, copy), clause("#z", "app/page.ts", "ui/z.ts"));
});
