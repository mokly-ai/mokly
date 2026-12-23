import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { InstanceEdit } from "../packages/mokly/src/generated/sidecar/InstanceEdit.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import { viteFixture } from "./fixtures/vite/support.js";
import {
  installBindings,
  sidecarFixture,
  startSidecar,
} from "./helpers/sidecar.js";

test("an instance edit sets and unsets the props of one story component", async (context) => {
  const { root, params } = await viteFixture(context);
  await fs.cp(
    path.join(sidecarFixture, "story-usage"),
    path.join(root, "usage"),
    { recursive: true },
  );
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>("bundle", {
    ...params,
    parts: [{}],
    entryFiles: ["usage/screen.mockup.tsx"],
    storiesFiles: ["usage/button.stories.tsx", "usage/field.stories.tsx"],
  });
  await sidecar.call("cssModules", { generation, classMaps: {} });
  const bindings = await installBindings(sidecar, generation, {
    "usage/button.stories.tsx#default": { path: "button", title: "Button" },
  });
  const handle = "usage/screen.mockup.tsx#default";
  const render = (instanceEdits?: Record<string, InstanceEdit>) =>
    sidecar.call<RenderResult>("renderScreen", {
      generation,
      viewport: "mobile",
      colorScheme: "light",
      props: {},
      handle,
      entry: bindings[handle],
      ...(instanceEdits ? { instanceEdits } : {}),
    });
  const saved = await render();
  const [memo, button] = saved.instances;
  assert.ok(memo && button);
  const edited = await render({
    [memo.key]: { componentPath: "button", set: {}, unset: ["id"] },
    [button.key]: {
      componentPath: "button",
      set: { label: "Edited label" },
      unset: [],
    },
  });
  assert.match(edited.html, /<button>Edited label<\/button>/);
  assert.doesNotMatch(edited.html, /<button>First<\/button>/);
  assert.deepEqual(
    edited.instances.slice(0, 2).map(({ key, props }) => ({ key, props })),
    [
      { key: memo.key, props: { label: ["string", "Memo"] } },
      { key: button.key, props: { label: ["string", "Edited label"] } },
    ],
  );
  assert.deepEqual(edited.instances.slice(2), saved.instances.slice(2));
  assert.equal((await render()).html, saved.html);
});
