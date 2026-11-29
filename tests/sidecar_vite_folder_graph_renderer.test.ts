import assert from "node:assert/strict";
import test from "node:test";

import type { PageResult } from "../packages/mokly/src/generated/sidecar/PageResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  central,
  folderGraphSidecar,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

test("a page-only graph ignores a renderer import failure while a React graph uses its captured renderer", async (context) => {
  const screen = "packages/app/specs/screen.mockup.tsx";
  const page = "packages/ui/specs/page.mockup.ts";
  const required = "packages/ui/specs/required.mockup.tsx";
  const renderer = "shared/renderer.tsx";
  const screenCode = `import React from 'react'; import { defineScreen } from '@mokly/mokly';
    export default defineScreen({ title: 'Screen', description: '', relatedDocs: [], render: () => <p>Screen</p> });`;
  const fixture = await folderGraphSidecar(context, {
    [screen]: screenCode,
    [required]: screenCode,
    [page]: `import { definePage } from '@mokly/mokly';
      export default definePage({ title: 'Page', description: '', relatedDocs: [], render: () => '<p>Page</p>' });`,
    [renderer]: `import React from 'react'; import label from '#renderer-only';
      export default ({ node }) => <section data-renderer={label}>{node}</section>;`,
    "shared/renderer-label.ts": `export default 'app';`,
    "packages/app/vite.config.ts": `export default { resolve: { alias: {
      '#renderer-only': new URL('../../shared/renderer-label.ts', import.meta.url).pathname,
    } } };`,
  });
  const params = {
    ...fixture.params,
    entryFiles: [screen, page],
    renderer,
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: { [screen]: app, [page]: central },
    },
  };
  const { generation, compiled, modules } = await fixture.compile(params);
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

  await fixture.worker.replaceWorker();
  const { generation: requiredGeneration } = await fixture.compile({
    ...params,
    entryFiles: [screen, required],
    viteInputs: {
      ...params.viteInputs,
      entryFolders: { [screen]: app, [required]: central },
    },
  });
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", {
    generation: requiredGeneration,
    classMaps: {},
  });
  await assert.rejects(
    sidecar.call("describe", { generation: requiredGeneration }),
    {
      code: "bundle-failed",
      message: /shared\/renderer\.tsx.*#renderer-only/s,
    },
  );
});
