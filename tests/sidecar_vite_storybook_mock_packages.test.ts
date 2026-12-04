import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  dependencyFiles,
  mockPreview,
  mockSession,
  preview,
} from "./fixtures/storybook_mocks.js";
import {
  configFile,
  folder,
  reactViteMain,
  renderStory,
  story,
  storySidecar,
  storySource,
} from "./fixtures/storybook_vite.js";

const name = "fixture-session";
const esmFiles = {
  "node.mjs": 'export const session = () => "node";',
  "storybook.mjs": 'export const session = () => "storybook";',
  "browser.mjs": 'export const session = () => "browser";',
};

for (const { scenario, exports, label, external } of [
  { scenario: "one entry", exports: "./node.mjs", label: "undefined" },
  {
    scenario: "node before storybook",
    exports: {
      node: "./node.mjs",
      storybook: "./storybook.mjs",
      browser: "./browser.mjs",
    },
    label: "node",
  },
  {
    scenario: "separate node and browser builds",
    exports: { node: "./node.mjs", browser: "./browser.mjs" },
    label: "node",
  },
  {
    scenario: "a storybook build distinct from browser",
    exports: { storybook: "./storybook.mjs", browser: "./browser.mjs" },
    label: "storybook",
  },
  {
    scenario: "explicit SSR externalization",
    exports: { node: "./node.mjs", browser: "./browser.mjs" },
    label: "node",
    external: true,
  },
]) {
  test(`a Storybook mock uses the server entry of an ES module package with ${scenario}`, async (context) => {
    const fixture = await storySidecar(context, {
      ...dependencyFiles(name, { exports }, esmFiles),
      ...(external && {
        "packages/ui/vite.config.mjs": `export default { ssr: { external: [${JSON.stringify(name)}] } };`,
      }),
      [`${folder}/main.ts`]: reactViteMain,
      [preview]: mockPreview(
        `sb.mock(${JSON.stringify(name)}${label === "undefined" ? "" : ", { spy: true }"});`,
      ),
      [story]: storySource(
        `String(session()) + '|' + mocked(session).mock?.calls.length`,
        `import { session } from '${name}'; import { mocked } from 'storybook/test';`,
      ),
    });
    const result = await fixture.compile();
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      `<output>${label}|1</output>`,
    );
  });
}

const cjsFiles = dependencyFiles(
  name,
  { exports: "./index.cjs" },
  {
    "index.cjs": 'module.exports = () => "real CommonJS";',
  },
);
const cjsStory = storySource("session()", `import session from '${name}';`);

for (const [mode, options] of [
  ["automock", ""],
  ["spy", ", { spy: true }"],
]) {
  test(`a CommonJS package ${mode} fails evaluation with bundle-failed`, async (context) => {
    const fixture = await storySidecar(context, {
      ...cjsFiles,
      [preview]: mockPreview(`sb.mock('${name}'${options});`),
      [story]: cjsStory,
    });
    const result = await fixture.compile();
    await fixture.worker.sidecar.call("cssModules", {
      generation: result.generation,
      classMaps: {},
    });
    await assert.rejects(
      fixture.worker.sidecar.call("describe", {
        generation: result.generation,
      }),
      {
        code: "bundle-failed",
        message:
          /node_modules\/fixture-session\/index\.cjs: module is not defined/,
      },
    );
  });
}

test("a Storybook manual mock replaces a CommonJS package", async (context) => {
  const fixture = await storySidecar(context, {
    ...cjsFiles,
    [`packages/ui/__mocks__/${name}.js`]:
      'export default () => "mock CommonJS";',
    [preview]: mockPreview(`sb.mock('${name}');`),
    [story]: cjsStory,
  });
  const result = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, result),
    "<output>mock CommonJS</output>",
  );
});

test("a workspace-linked package uses the adjacent Storybook mock and watches its edits", async (context) => {
  const workspace = "packages/workspace-session";
  const manual = `${workspace}/__mocks__/index.mjs`;
  const fixture = await storySidecar(context, {
    [`${workspace}/package.json`]: `{"name":"${name}","exports":"./index.mjs"}`,
    [`${workspace}/index.mjs`]:
      'export const session = () => "real workspace";',
    [manual]: 'export const session = () => "adjacent mock";',
    [`packages/ui/__mocks__/${name}.js`]: mockSession,
    [preview]: mockPreview(`sb.mock('${name}');`),
    [story]: storySource("session()", `import { session } from '${name}';`),
  });
  const installed = path.join(fixture.root, "packages/ui/node_modules", name);
  await fs.mkdir(path.dirname(installed), { recursive: true });
  await fs.symlink(path.join(fixture.root, workspace), installed, "junction");
  const first = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, first),
    "<output>adjacent mock</output>",
  );
  await fixture.write(manual, 'export const session = () => "edited mock";');
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  await fixture.worker.replaceWorker();
  const second = await fixture.compile();
  assert.equal(
    await renderStory(fixture.worker.sidecar, second),
    "<output>edited mock</output>",
  );
});

const importer = "fixture-session-reader";
for (const [noExternal, expected] of [
  [false, "node|mock session"],
  [true, "mock session|mock session"],
] as const) {
  test(`a package loaded by ${noExternal ? "Vite with ssr.noExternal sees" : "Node bypasses"} a Storybook mock`, async (context) => {
    const fixture = await storySidecar(context, {
      ...dependencyFiles(name, { exports: "./node.mjs" }, esmFiles),
      ...dependencyFiles(
        importer,
        { exports: "./index.mjs" },
        {
          "index.mjs": `import { session } from '${name}'; export const readSession = () => session();`,
        },
      ),
      [`packages/ui/__mocks__/${name}.js`]: mockSession,
      [preview]: mockPreview(`sb.mock('${name}');`),
      [story]: storySource(
        `readSession() + '|' + session()`,
        `import { readSession } from '${importer}'; import { session } from '${name}';`,
      ),
      ...(noExternal && {
        [configFile]: `import { defineMoklyVite } from '@mokly/mokly/vite';
          export default defineMoklyVite(async ({ storybook }) => {
            const config = await storybook();
            return { ...config, ssr: { ...config.ssr, noExternal: ['${importer}'] } };
          });`,
      }),
    });
    const result = await fixture.compile(
      noExternal
        ? { viteInputs: { rebuildFiles: [], config: configFile } }
        : {},
    );
    assert.equal(
      await renderStory(fixture.worker.sidecar, result),
      `<output>${expected}</output>`,
    );
  });
}
