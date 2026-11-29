import assert from "node:assert/strict";
import test from "node:test";

import {
  dependencyFiles,
  mockPreview,
  preview,
} from "./fixtures/storybook_mocks.js";
import {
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
