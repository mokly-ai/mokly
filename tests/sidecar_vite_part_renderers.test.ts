import assert from "node:assert/strict";
import fs from "node:fs/promises";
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

test("a bundle whose renderer misses a module names each place of the module, and a file there ends its reuse", async (context) => {
  const second = "second/renderer.tsx";
  const fixture = await folderGraphSidecar(context, {
    [home]: screen("Home"),
    "first/renderer.tsx": renderer("first"),
    [second]: `import "../kit/new/theme"; ${renderer("second")}`,
  });
  const params: BundleParams = {
    ...fixture.params,
    entryFiles: [home],
    storiesFiles: [],
    parts: [
      { renderer: "first/renderer.tsx", storybook: central },
      { renderer: second, storybook: app },
    ],
    fileParts: { [home]: 0 },
    viteInputs: { rebuildFiles: [] },
  };
  const bundle = async () => {
    const result = await fixture.worker.sidecar.call<BundleResult>("bundle", {
      ...params,
      capture: "serveEdit",
    });
    const graphs = result.compiled.vite?.folderGraphs ?? [];
    const graph = graphs.find(({ folder }) => folder === app);
    return { ...result, state: graph?.renderers[second]?.status };
  };
  const place = "kit/new/theme.ts";
  const failed = await bundle();
  assert.equal(failed.state, "failed");
  assert.equal(failed.compiled.metadataInputs[place], null);
  assert.equal(failed.readStates?.[place], null);
  assert.equal(typeof failed.readStates?.[second], "string");
  const file = path.join(fixture.root, place);
  assert.equal((await bundle()).reused, true);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, "export const theme = 1;");
  await assert.rejects(bundle(), /Vite needs a fresh worker process/);
  await fixture.worker.replaceWorker();
  assert.equal((await bundle()).state, "ready");
});
