import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  central,
  folderGraphSidecar,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

const home = "packages/app/specs/home.mockup.tsx";
const away = "packages/app/specs/away.mockup.tsx";
const badge = "packages/app/specs/badge.mockup.tsx";
const axes = { viewport: "mobile", colorScheme: "light" } as const;

function screen(title: string) {
  return `import React from 'react'; import { defineScreen } from '@mokly/mokly';
    export default defineScreen({ title: '${title}', description: '', render: () => <p>${title}</p> });`;
}

function renderer(part: string) {
  return `import React from 'react';
    export default ({ node }) => <main data-part="${part}">{node}</main>;`;
}

test("two parts in one Storybook folder graph wrap their own screens and components with their own renderers", async (context) => {
  const fixture = await folderGraphSidecar(context, {
    [home]: screen("Home"),
    [away]: screen("Away"),
    [badge]: `import React from 'react'; import { defineComponent } from '@mokly/mokly';
      export default defineComponent({ element: 'app-badge', title: 'Badge', description: '',
        propSchema: { type: 'object', additionalProperties: false, properties: {} }, props: {},
        render: () => <b>Badge</b> });`,
    "first/renderer.tsx": renderer("first"),
    "second/renderer.tsx": renderer("second"),
  });
  // One setup gives one graph, and a part with a second folder gives a graph
  // for each folder.
  for (const folders of [[app], [central, app]]) {
    await fixture.worker.replaceWorker();
    const others = folders
      .filter((folder) => folder !== app)
      .map((storybook) => ({ storybook }));
    const params: BundleParams = {
      ...fixture.params,
      entryFiles: [home, away, badge],
      storiesFiles: [],
      parts: [
        ...others,
        { renderer: "first/renderer.tsx", storybook: app },
        { renderer: "second/renderer.tsx", storybook: app },
      ],
      fileParts: {
        [home]: others.length,
        [away]: others.length + 1,
        [badge]: others.length + 1,
      },
      viteInputs: { rebuildFiles: [] },
    };
    const { generation } = await fixture.compile(params);
    const sidecar = fixture.worker.sidecar;
    await sidecar.call("cssModules", { generation, classMaps: {} });
    await installBindings(sidecar, generation);
    for (const [file, title, part] of [
      [home, "Home", "first"],
      [away, "Away", "second"],
    ] as const) {
      const rendered = await sidecar.call<RenderResult>("renderScreen", {
        ...axes,
        generation,
        handle: `${file}#default`,
        entry: { path: title.toLowerCase(), title },
        props: {},
      });
      assert.equal(
        rendered.html,
        `<main data-part="${part}"><p>${title}</p></main>`,
        `${folders.join(", ")}: ${title}`,
      );
    }
    const component = await sidecar.call<RenderResult>("renderComponent", {
      ...axes,
      generation,
      handle: `${badge}#default`,
      entry: { path: "badge", title: "Badge" },
      props: {},
      slots: {},
      ignoreScope: "enabled",
    });
    assert.match(component.html, /<main data-part="second">/, `${folders}`);
    assert.doesNotMatch(component.html, /data-part="first"/, `${folders}`);
  }
});

test("the graph of the setup of a part without JavaScript files compiles its renderer, also the app setup of its base folder when its Storybook folder does not exist", async (context) => {
  const first = "first/renderer.tsx";
  const second = "second/renderer.tsx";
  const ready = { status: "ready" } as const;
  const fixture = await folderGraphSidecar(context, {
    [home]: screen("Home"),
    [first]: renderer("first"),
    [second]: renderer("second"),
  });
  // The second part has only HTML screens, which the request does not list.
  for (const [storybook, expected] of [
    [app, { [central]: { [first]: ready }, [app]: { [second]: ready } }],
    [
      "second/.storybook",
      { [central]: { [first]: ready }, "./second": { [second]: ready } },
    ],
  ] as const) {
    await fixture.worker.replaceWorker();
    const { compiled } = await fixture.compile({
      ...fixture.params,
      entryFiles: [home],
      storiesFiles: [],
      parts: [
        { renderer: first, storybook: central },
        { renderer: second, storybook, dir: "second" },
      ],
      fileParts: { [home]: 0 },
      viteInputs: { rebuildFiles: [] },
    });
    assert.deepEqual(
      Object.fromEntries(
        (compiled.vite?.folderGraphs ?? []).map(({ folder, renderers }) => [
          folder,
          renderers,
        ]),
      ),
      expected,
      storybook,
    );
  }
});

/** The bundle of a home screen and of a second renderer in another graph, which no page needs. */
async function unusedRenderer(
  context: test.TestContext,
  imports: string,
  files: Record<string, string> = {},
) {
  const second = "second/renderer.tsx";
  const fixture = await folderGraphSidecar(context, {
    [home]: screen("Home"),
    "first/renderer.tsx": renderer("first"),
    [second]: `${imports} ${renderer("second")}`,
    ...files,
  });
  const params: BundleParams = {
    ...fixture.params,
    entryFiles: [home],
    storiesFiles: [],
    parts: [
      { renderer: "first/renderer.tsx", storybook: central },
      { renderer: second, storybook: "second/.storybook", dir: "second" },
    ],
    fileParts: { [home]: 0 },
    viteInputs: { rebuildFiles: [] },
  };
  const request = () =>
    fixture.worker.sidecar.call<BundleResult>("bundle", {
      ...params,
      capture: "serveEdit",
    });
  const bundle = async () => {
    // The pool sends the request again to a new worker, as here.
    const result = await request().catch(async (error: Error) => {
      assert.match(error.message, /Vite needs a fresh worker process/);
      await fixture.worker.replaceWorker();
      return request();
    });
    const graphs = result.compiled?.vite?.folderGraphs ?? [];
    const graph = graphs.find(({ folder }) => folder === "./second");
    return { ...result, state: graph?.renderers[second]?.status };
  };
  return { ...fixture, bundle, params, second };
}

test("a bundle whose renderer misses a module names each place of the module, and a file there ends its reuse", async (context) => {
  const { bundle, params, root, second, worker } = await unusedRenderer(
    context,
    'import "../kit/new/theme";',
  );
  const place = "kit/new/theme.ts";
  const failed = await bundle();
  const { compiled, generation, modules } = failed;
  assert.equal(failed.state, "failed");
  assert.equal(compiled.vite?.missingPlaces?.[place], null);
  assert.equal(place in compiled.metadataInputs, false);
  const read = failed.readStates?.[second];
  assert.equal(typeof read, "string");
  const reused = await bundle();
  assert.equal(reused.reused, true);
  assert.equal(reused.readStates?.[second], read);
  await worker.replaceWorker();
  await worker.sidecar.call("restoreGeneration", {
    generation,
    params,
    compiled,
    modules,
  });
  assert.equal((await bundle()).readStates?.[second], read);
  const file = path.join(root, place);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, "export const theme = 1;");
  assert.equal((await bundle()).state, "ready");
});

test("a renderer that still misses its module after another edit compiles when the module appears", async (context) => {
  const { bundle, root, second } = await unusedRenderer(
    context,
    'import "../kit/new/theme";',
  );
  const place = "kit/new/theme.ts";
  const file = path.join(root, place);
  await fs.mkdir(path.dirname(file), { recursive: true });
  assert.equal((await bundle()).state, "failed");
  await fs.writeFile(path.join(root, home), screen("Edited"));
  const edited = await bundle();
  assert.equal(edited.reused, false);
  assert.equal(edited.compiled.vite?.missingPlaces?.[place], null);
  await fs.writeFile(file, "export const theme = 1;");
  assert.equal((await bundle()).state, "ready");
  await fs.rm(file);
  const removed = await bundle();
  assert.equal(removed.state, "failed");
  assert.equal(removed.compiled.vite?.missingPlaces?.[place], null);
  await fs.writeFile(file, "export const theme = 2;");
  assert.equal((await bundle()).state, "ready");
  await fs.rm(file);
  assert.equal((await bundle()).state, "failed");
  await fs.writeFile(path.join(root, second), renderer("second"));
  const repaired = await bundle();
  assert.equal(repaired.state, "ready");
  assert.equal(repaired.compiled.vite?.missingPlaces, undefined);
});

test("a renderer that links to a file outside the project fails alone, and the bundle does not read that file", async (context) => {
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-outside-"));
  context.after(() => fs.rm(outside, { recursive: true, force: true }));
  const target = path.join(outside, "theme.ts");
  await fs.writeFile(target, "export const theme = 1;");
  const { bundle, root } = await unusedRenderer(
    context,
    'import "../kit/theme";',
    {
      "kit/start.ts": "",
      "second/vite.config.mjs":
        "export default { resolve: { preserveSymlinks: true } };",
    },
  );
  await fs.symlink(target, path.join(root, "kit/theme.ts"));
  const { compiled, state } = await bundle();
  assert.equal(state, "failed");
  const { missingPlaces } = compiled.vite!;
  assert.equal(typeof missingPlaces?.["kit/theme.ts"], "string");
  const digest = createHash("sha256")
    .update("export const theme = 1;")
    .digest("hex");
  assert.equal(JSON.stringify(compiled).includes(digest), false);
  assert.equal((await bundle()).reused, true);
  await fs.chmod(target, 0);
  assert.equal((await bundle()).state, "failed");
});
