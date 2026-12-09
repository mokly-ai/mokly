import assert from "node:assert/strict";
import test from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  folderParts,
  uiStory,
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
    ...folderParts([central, app], {
      [screen]: app,
      [component]: central,
      [page]: central,
      [uiStory]: central,
      [appStory]: app,
    }),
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

test("unrelated relative imports do not add a split to a missing registration", async (context) => {
  const screen = "packages/app/specs/missing.mockup.tsx";
  const entry = "packages/ui/specs/registered.mockup.ts";
  const missing = "packages/app/specs/button.ts";
  const declaration = (
    title: string,
  ) => `import { defineComponent } from '@mokly/mokly';
    export const Button = defineComponent({ title: '${title}', description: '', relatedDocs: [],
      propSchema: { type: 'object', properties: {}, additionalProperties: false }, render: () => null });`;
  const fixture = await folderGraphSidecar(context, {
    [missing]: declaration("Missing"),
    "packages/ui/specs/button.ts": declaration("Registered"),
    [entry]: `export { Button as default } from './button';`,
    [screen]: `import React from 'react'; import { defineScreen } from '@mokly/mokly';
      import { Button } from './button';
      export default defineScreen({ title: 'Screen', description: '', relatedDocs: [],
        render: () => <Button.Component/> });`,
  });
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [screen, entry],
    ...folderParts([central, app], {
      [screen]: app,
      [entry]: central,
      [uiStory]: central,
      [appStory]: app,
    }),
  });
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  await assert.rejects(
    sidecar.call("renderScreen", {
      generation,
      handle: `${screen}#default`,
      entry: { path: "example", title: "Example" },
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    }),
    {
      code: "render-failed",
      message: `${screen} export default (mobile, light): unexported component Missing from ${missing}`,
    },
  );
});
