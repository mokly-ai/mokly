import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  folder,
  renderStory,
  story,
  storyMain,
  storyProject,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { build } from "./helpers/static_changes.js";

test("the Storybook viteFinal plugin transforms stories, screens, and components", async (context) => {
  const root = await storyProject(context, {
    "packages/ui/specs/screen.mockup.tsx": `import React from 'react';
      import { defineScreen } from '@mokly/mokly';
      export default defineScreen({ title: 'Screen', description: '',
        render: () => <output>{'__STORYBOOK_SETUP__'}</output> });`,
    "packages/ui/specs/component.mockup.tsx": `import React from 'react';
      import { defineComponent } from '@mokly/mokly';
      export default defineComponent({ title: 'Component', description: '',
        propSchema: { type: 'object', properties: {}, additionalProperties: false },
        render: () => <output>{'__STORYBOOK_SETUP__'}</output> });`,
  });
  await build(root, ["--no-changes", "--strict"], "plain", context.signal);
  for (const entry of ["card", "screen", "component"])
    assert.match(
      await generated(root, `${entry}/index.mobile.html`),
      /<output>merged:DEVELOPMENT<\/output>/,
      entry,
    );
});

test("the default .storybook folder selects its Vite setup", async (context) => {
  const fixture = await storySidecar(context, {}, true);
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>merged:DEVELOPMENT</output>",
  );
});

test("a main folder gives the Vite setup of its entry file only inside the source root", async (context) => {
  const entry = `${folder}/main.js/index.js`;
  const fixture = await storySidecar(context, { [entry]: storyMain("entry") });
  assert.equal(
    await renderStory(fixture.worker.sidecar, await fixture.compile()),
    "<output>entry:DEVELOPMENT</output>",
  );
  const linked = await storySidecar(context, {
    [`${folder}/main.js/package.json`]: "{}",
  });
  await fs.symlink(
    path.join(fixture.root, entry),
    path.join(linked.root, entry),
    "file",
  );
  await assert.rejects(linked.compile(), {
    code: "bundle-failed",
    message: /source is outside sourceRoot/,
  });
});

test("React renderer setup runs before a plain preview's beforeAll", async (context) => {
  const fixture = await storySidecar(context, {
    [`${folder}/preview.ts`]: `import { getConfig } from "storybook/test";
      const initialEventWrapper = getConfig().eventWrapper;
      export default { beforeAll() {
        globalThis.fixtureRendererReady = getConfig().eventWrapper !== initialEventWrapper;
      } };`,
    [story]: storySource("String(globalThis.fixtureRendererReady)"),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>true</output>",
  );
});

test("Vite reports its bundle error for the first preview even when a later preview compiles", async (context) => {
  const fixture = await storySidecar(
    context,
    {
      ".storybook/preview.mtsx":
        'const value: string = "unsupported"; export default { initialGlobals: { place: value } };',
      ".storybook/preview.cts": "export default {};",
    },
    true,
  );
  await assert.rejects(fixture.compile(), {
    code: "bundle-failed",
    message: /preview\.mtsx: vite: Parse failure/,
  });
});

test("a non-Vite Storybook framework fails with its folder and the app setup hint", async (context) => {
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: `export default { core: { builder: '@storybook/builder-webpack5' } };`,
  });
  await assert.rejects(fixture.compile(), {
    code: "bundle-failed",
    message: /packages\/ui\/\.storybook.*Vite builder.*app\(\)/s,
  });
});

test("a failing Storybook preset reports the version, tested range, and folder", async (context) => {
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: `throw new Error('fixture preset failed');`,
  });
  await assert.rejects(fixture.compile(), {
    code: "bundle-failed",
    message:
      /packages\/ui\/\.storybook.*Storybook 10\.6\.2.*\^10\.6\.2.*fixture preset failed.*app\(\)/s,
  });
});

test("Vite removes Storybook browser plugins before their config hooks run", async (context) => {
  const fixture = await storySidecar(context, {
    [`${folder}/main.ts`]: `export default {
      framework: '@storybook/react-vite',
      viteFinal(config) {
        const blocked = ['storybook:project-annotations-plugin', 'storybook:react-docgen-plugin',
          'storybook:external-globals-plugin', 'storybook:rollup-plugin-webpack-stats'];
        config.plugins.push(Promise.resolve(blocked.map(name => ({ name, config() { throw new Error(name); } }))));
        config.plugins.push({ name: 'fixture-check', configResolved(config) {
          if (config.plugins.some(plugin => blocked.includes(plugin.name))) throw new Error('browser plugin survived');
        }});
        return { ...config, define: { __RENDERED__: '"server"' } };
      },
    };`,
    [story]: storySource("__RENDERED__"),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>server</output>",
  );
});

test("the Storybook setup makes Vite resolve server imports with the storybook condition", async (context) => {
  const dependency = "packages/ui/node_modules/fixture-condition";
  const fixture = await storySidecar(context, {
    [`${dependency}/package.json`]: JSON.stringify({
      name: "fixture-condition",
      exports: { storybook: "./story.mjs", default: "./default.mjs" },
    }),
    [`${dependency}/story.mjs`]: 'export default "storybook export";',
    [`${dependency}/default.mjs`]: 'export default "default export";',
    [story]: storySource(
      "selected",
      'import selected from "fixture-condition";',
    ),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>storybook export</output>",
  );
});

test("the Storybook env preset uses the folder dotenv values and Vite builds the env object", async (context) => {
  const fixture = await storySidecar(context, {
    ".env":
      "STORYBOOK_MOKLY_FOREIGN=root\nVITE_MOKLY_LABEL=root\nMOKLY_PRESET_LEAK=root\nMOKLY_PRESET_OWN=root\n",
    "packages/ui/.env":
      "STORYBOOK_MOKLY_FOLDER=base\nVITE_MOKLY_LABEL=folder\nMOKLY_PRESET_OWN=folder\n",
    "packages/ui/.env.development.local": "STORYBOOK_MOKLY_FOLDER=local\n",
    [`${folder}/addon.mjs`]: `export const env = (values) => ({ ...values, STORYBOOK_MOKLY_ADDON: 'addon' });`,
    [`${folder}/main.ts`]: storyMain(
      "env",
      undefined,
      `
      addons: [new URL('./addon.mjs', import.meta.url).pathname],
      env: (values) => ({ ...values, STORYBOOK_MOKLY_MAIN: ['main', process.env.MOKLY_PRESET_LEAK, process.env.MOKLY_PRESET_OWN].join(':') }),`,
    ),
    [story]: storySource(`[
      import.meta.env.STORYBOOK_MOKLY_FOLDER, import.meta.env.STORYBOOK_MOKLY_ADDON,
      import.meta.env.STORYBOOK_MOKLY_MAIN, String(import.meta.env.STORYBOOK_MOKLY_FOREIGN),
      import.meta.env.MODE, import.meta.env.VITE_MOKLY_LABEL, import.meta.env['VITE_MOKLY_LABEL'],
      String(process.env.MOKLY_PRESET_LEAK), String(process.env.STORYBOOK_MOKLY_FOLDER),
    ].join('|')`),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>local|addon|main::folder|undefined|development|folder|folder|undefined|undefined</output>",
  );
});

test("a Next.js project expands its dotenv references with the values of the folder's parent", async (context) => {
  const fixture = await storySidecar(context, {
    "packages/ui/.env": "FIXTURE_REGION=west\n",
    "packages/web/.env":
      "FIXTURE_REGION=east\nNEXT_PUBLIC_FIXTURE_URL=https://$FIXTURE_REGION.example.test\n",
    "packages/web/next.config.mjs":
      "export default { env: { FIXTURE_CONFIG: process.env.FIXTURE_REGION + '|' + process.env.NEXT_PUBLIC_FIXTURE_URL } };",
    [`${folder}/main.ts`]: `export default {
      framework: { name: '@storybook/nextjs-vite', options: { nextConfigPath: '../web/next.config.mjs' } },
      stories: ['../specs/*.stories.tsx'],
    };`,
    [story]: storySource(
      "process.env.FIXTURE_CONFIG + '|' + process.env.NEXT_PUBLIC_FIXTURE_URL",
    ),
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>west|https://west.example.test|https://west.example.test</output>",
  );
});

for (const framework of ["react-vite", "nextjs-vite"]) {
  test(`Storybook's ${framework} framework compiles a story with Vite`, async (context) => {
    const fixture = await storySidecar(context, {
      [`${folder}/main.ts`]: storyMain(framework, `@storybook/${framework}`),
    });
    const result = await fixture.compile();
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      `<output>${framework}:DEVELOPMENT</output>`,
    );
  });
}

for (const [name, options] of [
  ["no nextConfigPath", "{}"],
  ["a relative nextConfigPath", "{ nextConfigPath: './next.config.mjs' }"],
] as const) {
  test(`a Next.js story reads the project of its folder's parent with ${name}`, async (context) => {
    const project = (label: string) =>
      `export default { env: { FIXTURE_CONFIG: '${label}:' + process.env.FIXTURE_VALUE + ':' + process.env.FIXTURE_ROOT } };`;
    const fixture = await storySidecar(context, {
      "next.config.mjs": project("root"),
      ".env":
        "FIXTURE_VALUE=root\nFIXTURE_ROOT=root\nNEXT_PUBLIC_FIXTURE=root\n",
      "packages/ui/next.config.mjs": project("folder"),
      "packages/ui/.env": "FIXTURE_VALUE=folder\nNEXT_PUBLIC_FIXTURE=folder\n",
      "packages/ui/.env.development": "NEXT_PUBLIC_ORDER=development\n",
      "packages/ui/.env.local": "NEXT_PUBLIC_ORDER=local\n",
      [`${folder}/main.ts`]: `export default {
        framework: { name: '@storybook/nextjs-vite', options: ${options} },
        stories: ['../specs/*.stories.tsx'],
      };`,
      [story]: storySource(
        "[process.env.FIXTURE_CONFIG, process.env.NEXT_PUBLIC_FIXTURE, process.env.NEXT_PUBLIC_ORDER].join('|')",
      ),
    });
    const result = await fixture.compile();
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      "<output>folder:folder:undefined|folder|development</output>",
    );
    await fixture.write("packages/ui/next.config.js", project("preferred"));
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  });
}

test("a new Next.js config between a project and the source root replaces the setup", async (context) => {
  const fixture = await storySidecar(context, {
    "next.config.mjs": "export default {};",
    [`${folder}/main.ts`]: storyMain("next", "@storybook/nextjs-vite"),
  });
  await fixture.compile();
  await fixture.write("packages/next.config.mjs", "export default {};");
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
});

test("a Next.js story of the source root keeps the dotenv order of its own Storybook", async (context) => {
  const fixture = await storySidecar(
    context,
    {
      ".env.development": "NEXT_PUBLIC_FIXTURE=development\n",
      ".env.local": "NEXT_PUBLIC_FIXTURE=local\n",
      ".storybook/main.ts": storyMain("root", "@storybook/nextjs-vite"),
      [story]: storySource("process.env.NEXT_PUBLIC_FIXTURE"),
    },
    true,
  );
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>development</output>",
  );
});
