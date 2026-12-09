import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { storySource } from "./fixtures/storybook_vite.js";
import {
  appPart,
  appSetupSidecar,
  home,
  screen,
  site,
  storybookMain,
  ui,
  uiPart,
  uiStory,
  viteConfig,
} from "./fixtures/vite_app_setups.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { bundleParams } from "./helpers/sidecar.js";

const mocked = `import { value } from '../../../shared/mocked';`;
const selected = `import selection from '#selection'; ${mocked}`;

test("a part without a Storybook folder compiles with the app setup of its base folder, out of reach of the preview mocks of another part", async (context) => {
  const fixture = await appSetupSidecar(context, {
    [`${ui}/main.ts`]: storybookMain({ "#selection": "./selection.ts" }),
    [`${ui}/selection.ts`]: 'export default "ui";',
    [`${ui}/preview.ts`]: `import { sb } from 'storybook/test';
      sb.mock(import('../../../shared/mocked.ts'));`,
    "shared/mocked.ts": "export const value = () => 'real';",
    "shared/__mocks__/mocked.ts": "export const value = () => 'mock';",
    [uiStory]: storySource("selection + '|' + value()", selected),
    [`${site}/vite.config.ts`]: viteConfig({ "#selection": "./selection.ts" }),
    [`${site}/selection.ts`]: 'export default "site";',
    [home]: screen("selection + '|' + value()", selected),
  });
  const { generation, compiled } = await fixture.compile({
    entryFiles: [home],
    storiesFiles: [uiStory],
    parts: [uiPart, appPart(site)],
    fileParts: { [uiStory]: 0, [home]: 1 },
  });
  assert.deepEqual(
    compiled.vite?.folderGraphs?.map(({ folder, roots }) => [folder, roots]),
    [
      [ui, [uiStory]],
      [`./${site}`, [home]],
    ],
  );
  await fixture.prepare(generation);
  assert.equal(
    await fixture.renderStory(generation, uiStory),
    "<output>ui|mock</output>",
  );
  assert.equal(
    (await fixture.renderScreen(generation, home)).html,
    "<output>site|real</output>",
  );
});

test("the optional file runs once for each app setup, with the base folder of its part in setupFolder", async (context) => {
  const docs = "apps/docs";
  const docsHome = `${docs}/specs/home.mockup.tsx`;
  const define = (value: string) =>
    `export default { define: { __SETUP__: ${JSON.stringify(JSON.stringify(value))} } };`;
  const fixture = await appSetupSidecar(context, {
    "mokly.vite.ts": `import path from 'node:path';
      import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(async ({ storybookFolder, setupFolder, app }) => {
        if (storybookFolder !== undefined || !path.isAbsolute(setupFolder))
          throw new Error('unexpected setup ' + storybookFolder + ' ' + setupFolder);
        (globalThis.fixtureSetupFolders ??= []).push(setupFolder);
        const config = await app();
        return setupFolder.endsWith('/${docs}')
          ? { ...config, define: { ...config.define, __SETUP__: '"docs changed"' } }
          : config;
      });`,
    [`${site}/vite.config.ts`]: define("site config"),
    [`${docs}/vite.config.ts`]: define("docs config"),
    [home]: screen(
      "__SETUP__ + '|' + [...globalThis.fixtureSetupFolders].sort().join(',')",
    ),
    [docsHome]: screen("__SETUP__"),
  });
  const { generation } = await fixture.compile({
    entryFiles: [home, docsHome],
    storiesFiles: [],
    parts: [appPart(site), appPart(docs)],
    fileParts: { [home]: 0, [docsHome]: 1 },
    viteInputs: { rebuildFiles: [], config: "mokly.vite.ts" },
  });
  await fixture.prepare(generation);
  const root = await fs.realpath(fixture.root);
  assert.equal(
    (await fixture.renderScreen(generation, home)).html,
    `<output>site config|${path.join(root, docs)},${path.join(root, site)}</output>`,
  );
  assert.equal(
    (await fixture.renderScreen(generation, docsHome)).html,
    "<output>docs changed</output>",
  );
});

test("the setup of the first part whose files compile selects the React of every graph", async (context) => {
  const fixture = await appSetupSidecar(context, {
    [`${ui}/main.ts`]: storybookMain({}),
    [uiStory]: storySource("'story'"),
    [`${site}/vite.config.ts`]: `export default { resolve: { alias: [{ find: /^react$/,
      replacement: new URL('./selected/node_modules/react/index.js', import.meta.url).pathname }] } };`,
    [home]: `import React from 'react'; import { defineScreen } from '@mokly/mokly';
      function Hook() { const [value] = React.useState('hook'); return <output>{value}</output>; }
      export default defineScreen({ title: 'Screen', description: '', relatedDocs: [], render: () => <Hook/> });`,
  });
  const copy = path.join(await fs.realpath(fixture.root), site, "selected");
  const selected = path.join(copy, "node_modules/react");
  await fs.cp(path.resolve("node_modules/react"), selected, {
    recursive: true,
  });
  const moduleResolution = {
    ...bundleParams().moduleResolution,
    packageRoots: [copy, path.resolve(".")],
  };
  // The first part selects React while its screen compiles. Without files, it
  // leaves React to the setup of the next part, which aliases no React.
  for (const [entryFiles, react] of [
    [[home], path.join(selected, "index.js")],
    [[], await fs.realpath(path.resolve("node_modules/react/index.js"))],
  ] as const) {
    await fixture.worker.replaceWorker();
    const { generation, compiled } = await fixture.compile({
      entryFiles: [...entryFiles],
      storiesFiles: [uiStory],
      parts: [appPart(site), uiPart],
      fileParts: Object.fromEntries([
        ...entryFiles.map((file) => [file, 0] as const),
        [uiStory, 1],
      ]),
      moduleResolution,
    });
    const label = `${entryFiles.length} screens`;
    assert.equal(compiled.peers.react, react, label);
    await fixture.prepare(generation);
    assert.equal(
      await fixture.renderStory(generation, uiStory),
      "<output>story</output>",
      label,
    );
    for (const file of entryFiles)
      assert.equal(
        (await fixture.renderScreen(generation, file)).html,
        "<output>hook</output>",
        label,
      );
  }
});

for (const side of ["head", "base"] as const) {
  test(`the ${side} app setup of a part reads the Vite config and the env files of its base folder as setup inputs`, async (context) => {
    const fixture = await reviewFixture(context, side);
    const page = `${site}/review.mockup.ts`;
    const [workingRoot] = fixture.params.repositoryRoots;
    assert.ok(workingRoot);
    Object.assign(fixture.params, {
      entryFiles: [page],
      parts: [appPart(site)],
      fileParts: { [page]: 0 },
      ...(side === "base" && {
        viteInputs: {
          rebuildFiles: [],
          baseEnv: { workingRoot, indexed: [], pinned: [], links: {} },
        },
      }),
    });
    // The base side reads an env file that Git tracks on neither side from
    // the working tree.
    const env = (folder: string) =>
      side === "base"
        ? path.relative(fixture.root, path.join(workingRoot, folder, ".env"))
        : path.join(folder, ".env");
    for (const [folder, value] of [
      [site, "site"],
      [".", "root"],
    ] as const) {
      await fixture.write(env(folder), `VITE_SETUP=${value} env\n`);
      await fixture.write(
        path.join(folder, "vite.config.mjs"),
        `export default { define: { __SETUP__: '"${value} config"' } };`,
      );
    }
    await fixture.write(
      page,
      reviewPage("__SETUP__ + '|' + import.meta.env.VITE_SETUP"),
    );
    const bundle = await fixture.compile();
    assert.match(
      (await fixture.render(bundle, page)).html,
      /<body>site config\|site env<\/body>/,
    );
    const inputs = bundle.compiled.metadataInputs;
    assert.equal(typeof inputs[`${site}/vite.config.mjs`], "string");
    assert.equal(inputs[`${site}/vite.config.js`], null);
    const siteEnv = bundle.compiled.vite?.envInputs?.find(
      ({ name }) => name === `${site}/.env`,
    );
    assert.deepEqual(
      siteEnv && [siteEnv.digest !== null, siteEnv.working, siteEnv.render],
      [true, side === "base", true],
    );
  });
}
