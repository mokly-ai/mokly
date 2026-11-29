import assert from "node:assert/strict";
import test from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  central,
  folderGraphSidecar,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

test("a wrapper and link match through a declaring path shared by both Storybook graphs", async (context) => {
  const screen = "packages/app/specs/screen.mockup.tsx";
  const component = "packages/ui/specs/button.mockup.ts";
  const page = "packages/ui/specs/destination.mockup.ts";
  const declaration = `import { getButton, getDestination } from './definitions';
    export const Button = getButton();
    export const destination = getDestination();`;
  const fixture = await folderGraphSidecar(context, {
    "shared/definitions.tsx": `import React from 'react';
      import { defineComponent, definePage } from '@mokly/mokly';
      const button = defineComponent({ title: 'Continue', description: '', relatedDocs: [],
        propSchema: { type: 'object', properties: {}, additionalProperties: false },
        render: () => <button>Continue</button> });
      const destination = definePage({ title: 'Destination', description: '', relatedDocs: [],
        render: () => '<p>Destination</p>' });
      export const getButton = () => button;
      export const getDestination = () => destination;`,
    "shared/a-central.ts": `import './z-shared';\n${declaration}`,
    "shared/z-shared.ts": declaration,
    [component]: `export { Button as default } from '../../../shared/a-central';`,
    [page]: `export { destination as default } from '../../../shared/a-central';`,
    [screen]: `import React from 'react';
      import { defineScreen, mockLink, MockLink } from '@mokly/mokly';
      import { Button, destination } from '../../../shared/z-shared';
      const link = mockLink(destination);
      export default defineScreen({ title: 'Example', description: '', relatedDocs: [],
        render: () => <><Button.Component/><MockLink to={destination}>Live</MockLink><a href={link}>Deferred</a></> });`,
  });
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [screen, component, page],
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: { [screen]: app, [component]: central, [page]: central },
    },
  });
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  const definitions = await sidecar.call<Definitions>("describe", {
    generation,
  });
  assert.deepEqual(definitions.diagnostics, []);
  await installBindings(sidecar, generation);
  const result = await sidecar.call<RenderResult>("renderScreen", {
    generation,
    handle: `${screen}#default`,
    entry: { path: "example", title: "Example" },
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.deepEqual(
    result.instances.map(({ componentPath }) => componentPath),
    ["button"],
  );
  assert.match(
    result.html,
    /<button>Continue<\/button>.*<a href="mock:destination">Live<\/a><a href="mock:destination">Deferred<\/a>/,
  );
});
