import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { PageResult } from "../packages/mokly/src/generated/sidecar/PageResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import { fetchKey } from "../packages/mokly/src/sidecar/vite-urls.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

test("a React graph uses its configured renderer despite an absolute alias and only a graph that renders a screen or a story of its part fails on its renderer", async (context) => {
  const screen = "packages/app/specs/screen.mockup.tsx";
  const page = "packages/ui/specs/page.mockup.ts";
  const required = "packages/ui/specs/required.mockup.tsx";
  const renderer = "shared/renderer.tsx";
  const dependency = "shared/renderer-suffix.ts";
  const ready = "shared/ready-renderer.tsx";
  const missingLabel = /shared\/renderer\.tsx.*#renderer-only/s;
  const screenCode = `import React from 'react'; import { defineScreen } from '@mokly/mokly';
    export default defineScreen({ title: 'Screen', description: '', relatedDocs: [], render: () => <p>Screen</p> });`;
  const fixture = await folderGraphSidecar(context, {
    [screen]: screenCode,
    [required]: screenCode,
    [page]: `import { definePage } from '@mokly/mokly';
      export default definePage({ title: 'Page', description: '', relatedDocs: [], render: () => '<p>Page</p>' });`,
    [renderer]: `import React from 'react'; import suffix from './renderer-suffix'; import label from '#renderer-only';
      export default ({ node }) => <section data-renderer={label + suffix}>{node}</section>;`,
    [dependency]: `export default '';`,
    [ready]: `import React from 'react';
      export default ({ node }) => <section data-renderer="ready">{node}</section>;`,
    "shared/alternate-renderer.tsx": `import React from 'react';
      export default ({ node }) => <section data-renderer="alias">{node}</section>;`,
    "shared/renderer-label.ts": `export default 'app';`,
    "packages/app/vite.config.ts": `import { fileURLToPath } from 'node:url';
      const file = (name) => fileURLToPath(new URL('../../' + name, import.meta.url));
      export default { resolve: { alias: {
        [file('${renderer}')]: file('shared/alternate-renderer.tsx'),
        '#renderer-only': file('shared/renderer-label.ts'),
      } } };`,
  });
  // The stories belong to parts without a renderer, so the page is the only
  // file of a part with the renderer in the central graph. The fifth part has
  // no file, so the central graph also defers its renderer, after the failing
  // one, and that renderer compiles.
  const params = {
    ...fixture.params,
    entryFiles: [screen, page],
    parts: [
      { storybook: central },
      { renderer, storybook: central },
      { renderer, storybook: app },
      { storybook: app },
      { renderer: ready, storybook: central },
    ],
    fileParts: { [uiStory]: 0, [page]: 1, [screen]: 2, [appStory]: 3 },
  };
  const { generation, compiled, modules } = await fixture.compile(params);
  const pageGraph = compiled.vite?.folderGraphs?.find(
    ({ folder }) => folder === central,
  );
  assert.ok(pageGraph);
  const pageRenderer = pageGraph.renderers[renderer];
  assert.ok(pageRenderer?.status === "failed");
  assert.match(pageRenderer.message, missingLabel);
  assert.deepEqual(pageGraph.renderers[ready], { status: "ready" });
  for (const file of [renderer, dependency]) {
    assert.equal(
      pageGraph.fetches.some(
        ({ result }) =>
          "id" in result &&
          path.normalize(result.id) === path.join(fixture.root, file),
      ),
      false,
      file,
    );
    assert.equal(
      pageGraph.moduleGraph.some(
        ({ path, imports }) => path === file || imports.includes(file),
      ),
      false,
      file,
    );
  }
  const exercise = async () => {
    const sidecar = fixture.worker.sidecar;
    await sidecar.call("cssModules", { generation, classMaps: {} });
    await installBindings(sidecar, generation);
    const plain = await sidecar.call<PageResult>("renderPage", {
      generation,
      handle: `${page}#default`,
    });
    assert.equal(plain.html, "<p>Page</p>");
    const react = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle: `${screen}#default`,
      entry: { path: "screen", title: "Screen" },
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
    assert.equal(
      react.html,
      '<section data-renderer="app"><p>Screen</p></section>',
    );
  };
  await exercise();
  await fixture.worker.replaceWorker();
  await fixture.worker.sidecar.call("restoreGeneration", {
    generation,
    compiled,
    modules,
    params,
  });
  await exercise();

  const rejectsRendererFailure = async (settings: BundleParams) => {
    await fixture.worker.replaceWorker();
    const bundle = await fixture.compile(settings);
    const rejects = async () => {
      const sidecar = fixture.worker.sidecar;
      const { generation } = bundle;
      await sidecar.call("cssModules", { generation, classMaps: {} });
      await assert.rejects(sidecar.call("describe", { generation }), {
        code: "bundle-failed",
        message: missingLabel,
      });
    };
    await rejects();
    await fixture.worker.replaceWorker();
    await fixture.worker.sidecar.call("restoreGeneration", {
      generation: bundle.generation,
      compiled: bundle.compiled,
      modules: bundle.modules,
      params: settings,
    });
    await rejects();
  };
  await rejectsRendererFailure({
    ...params,
    entryFiles: [screen, required],
    fileParts: { ...params.fileParts, [required]: 1 },
  });
  // A part with only stories in the central graph needs its renderer for its CSS.
  await rejectsRendererFailure({
    ...params,
    entryFiles: [],
    storiesFiles: [uiStory],
    parts: [{ renderer, storybook: central }, { storybook: app }],
    fileParts: { [uiStory]: 0 },
  });
});

test("the folder recipe replays a renderer and its shared provider with one record per fetch", async (context) => {
  const screen = "packages/app/specs/screen.mockup.tsx";
  const renderer = "shared/renderer.tsx";
  const provider = "shared/provider.ts";
  const theme = "shared/theme.ts";
  const fixture = await folderGraphSidecar(context, {
    [screen]: `import React from 'react'; import { defineScreen } from '@mokly/mokly';
      import { theme } from '../../../${provider}';
      export default defineScreen({ title: 'Screen', description: '', relatedDocs: [], render: () => <p>{theme}</p> });`,
    [renderer]: `import React from 'react'; import { theme } from './provider';
      export default ({ node }) => <section data-theme={theme}>{node}</section>;`,
    [provider]: `export { theme } from './theme';`,
    [theme]: `export const theme = 'blue';`,
  });
  const params = {
    ...fixture.params,
    entryFiles: [screen],
    parts: [
      { renderer, storybook: central },
      { renderer, storybook: app },
    ],
    fileParts: { [uiStory]: 0, [screen]: 1, [appStory]: 1 },
  };
  const { generation, compiled, modules } = await fixture.compile(params);
  const graphs = compiled.vite?.folderGraphs;
  const graph = graphs?.find(({ folder }) => folder === app);
  assert.ok(graph);
  await context.test(
    "captures the shared provider's theme request once",
    () => {
      const themeFetches = graph.fetches.filter(
        ({ result, importer }) =>
          "id" in result &&
          path.normalize(result.id) === path.join(fixture.root, theme) &&
          importer !== null &&
          path.normalize(importer) === path.join(fixture.root, provider),
      );
      assert.equal(themeFetches.length, 1, "theme fetches from the provider");
      const keys = graph.fetches.map(({ url, importer }) =>
        fetchKey(url, importer),
      );
      assert.equal(new Set(keys).size, keys.length);
    },
  );
  await context.test("records the state of the renderer in each graph", () => {
    assert.deepEqual(graph.renderers, { [renderer]: { status: "ready" } });
    assert.equal("rendererCapture" in graph, false);
    // The central graph renders only a story of the part, for which it
    // compiles the renderer for its CSS.
    assert.deepEqual(
      graphs?.find(({ folder }) => folder === central)?.renderers,
      { [renderer]: { status: "ready" } },
    );
  });

  await fixture.worker.replaceWorker();
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("restoreGeneration", {
    generation,
    params,
    compiled,
    modules,
  });
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  const rendered = await sidecar.call<RenderResult>("renderScreen", {
    generation,
    handle: `${screen}#default`,
    entry: { path: "screen", title: "Screen" },
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.equal(
    rendered.html,
    '<section data-theme="blue"><p>blue</p></section>',
  );
});
