import assert from "node:assert/strict";
import path from "node:path";
import test, { type TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { RenderStoryResult } from "../packages/mokly/src/generated/sidecar/RenderStoryResult.js";

import { consumer } from "./helpers/mokly_serve.js";
import {
  bundleParams,
  installBindings,
  sidecarFixture,
  startSidecar,
} from "./helpers/sidecar.js";

async function describeStoryFile(
  context: TestContext,
  file: string,
  directory = ".",
) {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: path.resolve(sidecarFixture, directory),
      entryFiles: [],
      parts: [{ storybook: ".storybook" }],
      storiesFiles: [file],
    }),
  );
  await sidecar.call("cssModules", { generation, classMaps: {} });
  const definitions = await sidecar.call<Definitions>("describe", {
    generation,
  });
  return { sidecar, generation, definitions };
}

test("CSF Factories describe and render a story after a helper export", async (context) => {
  const file = "factories/helper-before.stories.tsx";
  const { sidecar, generation, definitions } = await describeStoryFile(
    context,
    file,
  );
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Primary`],
  );
  await installBindings(sidecar, generation);
  const story = await sidecar.call<RenderResult>("renderStory", {
    generation,
    storyId: `${file}#Primary`,
    props: definitions.stories[0]!.props,
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.equal(
    story.html,
    '<section data-preview="factory"><button>Primary</button></section>',
  );
});

test("CSF Factories omit helper objects and functions after a story", async (context) => {
  const file = "factories/helper-after.stories.tsx";
  const { definitions } = await describeStoryFile(context, file);
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(definitions.components[0]?.variants, []);
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Primary`],
  );
});

test("CSF 3 stories use the composed definePreview settings", async (context) => {
  const file = "ordinary.stories.tsx";
  const { sidecar, generation } = await describeStoryFile(
    context,
    file,
    "factories",
  );
  await installBindings(sidecar, generation);
  const story = await sidecar.call<RenderResult>("renderStory", {
    generation,
    storyId: `${file}#Primary`,
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.equal(
    story.html,
    '<section data-preview="factory"><button>Ordinary story</button></section>',
  );
});

for (const { name, directory, html } of [
  {
    name: "CommonJS previews apply loaders and globals from exports.default",
    directory: "preview-commonjs-default",
    html: "<output>Loaded:default-theme</output>",
  },
  {
    name: "CommonJS previews apply named parameters beside exports.default",
    directory: "preview-commonjs-mixed",
    html: "<output>Loaded:preview-locale:dark-theme</output>",
  },
]) {
  test(name, async (context) => {
    const file = "entry.stories.tsx";
    const { sidecar, generation } = await describeStoryFile(
      context,
      file,
      directory,
    );
    await installBindings(sidecar, generation);
    const story = await sidecar.call<RenderResult>("renderStory", {
      generation,
      storyId: `${file}#Primary`,
      props: {},
      viewport: "mobile",
      colorScheme: "dark",
    });
    assert.equal(story.html, html);
  });
}

test("non-factory stories without a default export compose with empty meta", async (context) => {
  const file = "meta-less.stories.tsx";
  const { definitions } = await describeStoryFile(context, file);
  assert.deepEqual(definitions.diagnostics, []);
  assert.equal(definitions.components[0]?.title, "meta-less");
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Primary`],
  );
});

test("describe skips composition of an export tagged !mokly", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    [file]: `export default { render: () => <output>Healthy</output> };
      export const Excluded = { tags: ["!mokly"], get args() { throw new Error("excluded args read"); } };
      export const Healthy = {};`,
  });
  const { definitions } = await describeStoryFile(context, file, root);
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Healthy`],
  );
});

test("describe and render ignore inherited meta !mokly tags and preserve the getter receiver", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    [file]: `export default {
      __proto__: { tags: ["!mokly"], label: "Original meta" },
      get parameters() { return { label: this.label }; },
      render: (_args, { parameters }) => <output>{parameters.label}</output>,
    };
    export const Primary = {};`,
  });
  const { sidecar, generation, definitions } = await describeStoryFile(
    context,
    file,
    root,
  );
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Primary`],
  );
  await installBindings(sidecar, generation);
  const story = await sidecar.call<RenderResult>("renderStory", {
    generation,
    storyId: `${file}#Primary`,
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.equal(story.html, "<output>Original meta</output>");
});

test("an inherited meta mokly tag does not undo a preview !mokly tag", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    ".storybook/preview.ts": `export default { tags: ["!mokly"] };`,
    [file]: `export default { __proto__: { tags: ["mokly"] } };
      export const Primary = { get args() { throw new Error("excluded args read"); } };`,
  });
  const { definitions } = await describeStoryFile(context, file, root);
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(definitions.stories, []);
});

test("describe ignores an inherited meta excludeStories filter", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    [file]: `export default { __proto__: { excludeStories: ["Primary"] } };
      export const Primary = { render: () => <output>Primary</output> };`,
  });
  const { definitions } = await describeStoryFile(context, file, root);
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(
    definitions.stories.map(({ id }) => id),
    [`${file}#Primary`],
  );
});

test("describe leaves unrelated meta getters unread when meta has !mokly", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    [file]: `export default {
      tags: ["!mokly"],
      get args() { throw new Error("excluded meta args read"); },
    };
    export const Primary = {};`,
  });
  const { definitions } = await describeStoryFile(context, file, root);
  assert.deepEqual(definitions.diagnostics, []);
  assert.deepEqual(definitions.stories, []);
});

test("a healthy story renders when a sibling fails composition during render", async (context) => {
  const file = "entry.stories.tsx";
  const root = await consumer(context, {
    ".storybook/preview.ts": `export function beforeAll() { globalThis.fixtureSetupActive = true; }`,
    [file]: `export default { render: () => <output>Healthy</output> };
      export const Broken = { get args() {
        if (globalThis.fixtureSetupActive) throw new Error("sibling args read");
        return {};
      } };
      export const Healthy = {};`,
  });
  const { sidecar, generation } = await describeStoryFile(context, file, root);
  await installBindings(sidecar, generation);
  const render = (name: string) =>
    sidecar.call<RenderStoryResult>("renderStory", {
      generation,
      storyId: `${file}#${name}`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
  const healthy = await render("Healthy");
  assert.ok("html" in healthy, JSON.stringify(healthy));
  assert.equal(healthy.html, "<output>Healthy</output>");
  assert.deepEqual(await render("Broken"), {
    storyId: `${file}#Broken`,
    name: "Broken",
    reason: "sibling args read",
  });
});
