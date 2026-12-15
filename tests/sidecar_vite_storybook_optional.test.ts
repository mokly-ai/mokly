import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  configFile,
  folder,
  renderStory,
  story,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import { viteFiles } from "./fixtures/vite/support.js";

const viteInputs = { rebuildFiles: [], config: configFile };

test("the optional setup can remove a plugin from Storybook's Vite setup in memory", async (context) => {
  const fixture = await storySidecar(context, {
    [configFile]: `import { defineMoklyVite } from '@mokly/mokly/vite';
      import label from './label.mjs';
      let calls = 0;
      export default defineMoklyVite(async ({ storybookFolder, storybook }) => {
        if (++calls !== 1 || !storybookFolder.endsWith('/packages/ui/.storybook'))
          throw new Error('expected one call for the UI Storybook folder');
        const config = await storybook();
        return { ...config, plugins: config.plugins.filter(plugin => plugin.name !== 'fixture-copy'),
          define: { __OPTIONAL_SETUP__: JSON.stringify(label) } };
      });`,
    "tools/label.mjs": 'export default "optional setup";',
    [story]: storySource('"__STORYBOOK_SETUP__|" + __OPTIONAL_SETUP__'),
  });
  const before = await viteFiles(fixture.root);
  const result = await fixture.compile({ viteInputs });
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>__STORYBOOK_SETUP__|optional setup</output>",
  );
  assert.deepEqual(await viteFiles(fixture.root), before);
});

test("the optional setup can load the folder parent's app config without loading Storybook", async (context) => {
  const fixture = await storySidecar(context, {
    [configFile]: `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ app }) => app());`,
    [`${folder}/main.ts`]:
      "throw new Error('the Storybook loader must stay idle');",
    "packages/ui/vite.config.mjs": `export default { define: { __APP_CONFIG__: '"app setup"' } };`,
    [story]: storySource("__APP_CONFIG__"),
  });
  const result = await fixture.compile({ viteInputs });
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>app setup</output>",
  );
  assert.equal(result.compiled.metadataInputs[`${folder}/main.ts`], undefined);
});

test("a CommonJS optional file loads the app setup of the base folder of its part when there is no Storybook folder", async (context) => {
  const fixture = await storySidecar(
    context,
    {
      "tools/mokly.vite.cts": `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ storybookFolder, app }) => {
        if (storybookFolder !== undefined) throw new Error('expected no Storybook folder');
        return app();
      });`,
      "tools/vite.config.mjs": `export default { define: { __APP_CONFIG__: '"tools setup"' } };`,
      "vite.config.mjs": "throw new Error('must load the config in tools');",
      [story]: storySource("__APP_CONFIG__"),
    },
    true,
  );
  await fs.rm(path.join(fixture.root, ".storybook"), { recursive: true });
  const result = await fixture.compile({
    configurationDirectory: "tools",
    parts: [{ storybook: "tools/.storybook", dir: "tools" }],
    viteInputs: { rebuildFiles: [], config: "tools/mokly.vite.cts" },
  });
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>tools setup</output>",
  );
});
