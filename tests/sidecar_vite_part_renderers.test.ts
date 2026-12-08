import assert from "node:assert/strict";
import test from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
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
    export default defineScreen({ title: '${title}', description: '', relatedDocs: [], render: () => <p>${title}</p> });`;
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
      export default defineComponent({ element: 'app-badge', title: 'Badge', description: '', relatedDocs: [],
        propSchema: { type: 'object', additionalProperties: false, properties: {} }, props: {},
        render: () => <b>Badge</b> });`,
    "first/renderer.tsx": renderer("first"),
    "second/renderer.tsx": renderer("second"),
  });
  // One setup gives one graph, and a second folder gives a graph for each folder.
  for (const folders of [[app], [central, app]]) {
    await fixture.worker.replaceWorker();
    const params: BundleParams = {
      ...fixture.params,
      entryFiles: [home, away, badge],
      storiesFiles: [],
      storybookFolders: {},
      parts: [
        { renderer: "first/renderer.tsx" },
        { renderer: "second/renderer.tsx" },
      ],
      fileParts: { [home]: 0, [away]: 1, [badge]: 1 },
      viteInputs: {
        rebuildFiles: [],
        storybookFolders: folders,
        entryFolders: { [home]: app, [away]: app, [badge]: app },
      },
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
