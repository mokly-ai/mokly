import assert from "node:assert/strict";
import test from "node:test";

import type { BundleLiveResult } from "../packages/mokly/src/generated/sidecar/BundleLiveResult.js";

import { appStory } from "./fixtures/storybook_folder_graphs.js";
import { ownerAliasSidecar } from "./fixtures/storybook_owner_aliases.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { compiledPart } from "./helpers/live_bundle.js";
import { installBindings } from "./helpers/sidecar.js";

test("a restored Vite browser compile uses the workspace owner's alias", async (context) => {
  const fixture = await ownerAliasSidecar(
    context,
    `export { default as value } from '@/Button';`,
  );
  const bundle = await fixture.compile();
  const { generation } = bundle;
  assert.equal(await fixture.render(bundle), "<output>ui button</output>");
  const { sidecar } = await viteFixtureWorker(context, fixture.root);
  await sidecar.call("restoreGeneration", {
    ...bundle,
    params: fixture.params,
  });
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  const { parts } = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [0],
  });
  const { files, modules } = compiledPart(parts[0]);
  assert.ok(modules[`${appStory}#default`]);
  const code = files.map(({ text }) => text).join("\n");
  assert.match(code, /ui button/u);
  assert.doesNotMatch(code, /app button|ui plugin button|ui build/u);
});
