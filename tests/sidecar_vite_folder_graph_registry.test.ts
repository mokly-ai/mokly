import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import { describe } from "../packages/mokly/src/sidecar/describe.js";
import { render } from "../packages/mokly/src/sidecar/render.js";
import { ViteCompiler } from "../packages/mokly/src/sidecar/vite-compiler.js";
import { evaluateVite } from "../packages/mokly/src/sidecar/vite-evaluate.js";
import { withViteNodePeers } from "../packages/mokly/src/sidecar/vite-node-peers.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

const appEntry = "packages/app/specs/app-screen.mockup.tsx";
const uiEntry = "packages/ui/specs/component.mockup.tsx";
const uiPage = "packages/ui/specs/page.mockup.ts";
const uiFlow = "packages/ui/specs/flow.mockup.ts";
const icons = "shared/z-icons.tsx";
const renderer = "shared/renderer.tsx";

const view = (entry: string, name = "default") => ({
  handle: `${entry}#${name}`,
  entry: { path: "example", title: "Example" },
  props: {},
  viewport: "mobile" as const,
  colorScheme: "light" as const,
});

test("a wrapper, metadata and links use the other graph's registration through an import cycle and a symlink", async (context) => {
  const fixture = await folderGraphSidecar(context, {
    [icons]: `import React from 'react';
      import { defineComponent } from '@mokly/mokly';
      import { suffix } from './a-barrel';
      function CloseView(props, ref) { return <button ref={ref}>{'Close' + suffix}</button>; }
      const close = defineComponent({ title: 'Close', description: '', relatedDocs: [],
        propSchema: {type:'object',properties:{},additionalProperties:false},
        render: () => <CloseView/> });
      export const Icons = { Close: close, CloseView, get Hidden() { throw new Error('getter ran'); } };`,
    "shared/a-barrel.ts": `export { Icons, Icons as default } from './z-icons'; export const suffix = '!';`,
    "shared/destination.ts": `import { definePage, defineUseCase } from '@mokly/mokly';
      export const flow = defineUseCase({ title: 'Flow', description: '', relatedDocs: [], steps: [{ screenPath: 'example' }] });
      export default definePage({ title: 'Destination', description: '', relatedDocs: [], render: () => '<h1>Destination</h1>' });`,
    [uiEntry]: `import Icons from '../../../shared/a-barrel'; export default Icons.Close;`,
    [uiPage]: `export { default } from '../../../shared/destination';`,
    [uiFlow]: `export { flow as default } from '../../../shared/destination';`,
    [appEntry]: `import React from 'react';
      import { defineScreen, mockLink, MockLink } from '@mokly/mokly';
      import Icons from '../../../shared/alias.ts';
      import destination, { flow } from '../../../shared/destination';
      const deferred = mockLink(destination);
      export default defineScreen({ title: 'Example', description: '', relatedDocs: [], useCasePaths: [flow],
        render: () => <section><Icons.Close.Component/><MockLink to={destination}>Live</MockLink><a href={deferred}>Deferred</a></section> });`,
    [appStory]: `import { memo, forwardRef } from 'react'; import { Icons } from '../../../shared/a-barrel';
      export default { component: memo(forwardRef(Icons.CloseView)) }; export const Primary = {};`,
    [uiStory]: `import { Icons } from '../../../shared/a-barrel';
      export default { component: Icons.CloseView }; export const Primary = {};`,
  });
  await fs.symlink("a-barrel.ts", path.join(fixture.root, "shared/alias.ts"));
  const params = {
    ...fixture.params,
    entryFiles: [appEntry, uiEntry, uiPage, uiFlow],
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: {
        [appEntry]: app,
        [uiEntry]: central,
        [uiPage]: central,
        [uiFlow]: central,
      },
    },
  };
  const compiler = new ViteCompiler((line) => context.diagnostic(line));
  context.after(() => compiler.dispose());
  const { generation } = await compiler.bundle(params, build, "full");
  generation.maps = {};
  await withViteNodePeers(generation, async () => {
    await evaluateVite(generation);
    const definitions = await describe(generation);
    assert.deepEqual(definitions.diagnostics, []);
    assert.deepEqual(definitions.screens[0]?.useCasePaths, [
      { handle: `${uiFlow}#default` },
    ]);
    for (const binding of generation.registrations.values())
      binding.path =
        binding.handle === `${uiPage}#default` ? "destination" : "close";
    const result = await render(generation, "screen", {
      ...view(appEntry),
      generation: generation.id,
    });
    assert.deepEqual(
      result.instances.map(({ componentPath }) => componentPath),
      ["close"],
    );
    assert.match(
      result.html,
      /<button>Close!<\/button>.*<a href="mock:destination">Live<\/a><a href="mock:destination">Deferred<\/a>/,
    );
    const meta = Object.getOwnPropertyDescriptor(
      generation.exports?.stories[appStory]?.default ?? {},
      "component",
    )?.value;
    const component = Object.getOwnPropertyDescriptor(
      generation.exports?.stories[uiStory]?.default ?? {},
      "component",
    )?.value;
    const key = { module: icons, exportName: "Icons", members: ["CloseView"] };
    assert.ok(
      generation.registrations
        .componentKeys(central, component)
        .some((value) => JSON.stringify(value) === JSON.stringify(key)),
    );
    assert.ok(
      generation.registrations
        .componentKeys(app, meta)
        .some((value) => JSON.stringify(value) === JSON.stringify(key)),
    );
  });
});

test("a shared declaring path leaves the wrapper and link split diagnostics intact", async (context) => {
  const from = "packages/app/target.tsx";
  const to = "packages/app/config/target.tsx";
  const link = "packages/app/specs/link.mockup.tsx";
  const config = `export default { resolve: { alias: { '#definition': new URL('./target.tsx', import.meta.url).pathname } } };`;
  const target = (
    title: string,
  ) => `import { defineComponent, definePage } from '@mokly/mokly';
    export const Button = defineComponent({ title: '${title} button', description: '', relatedDocs: [],
      propSchema: {type:'object',properties:{},additionalProperties:false}, render: () => null });
    export const destination = definePage({ title: '${title} page', description: '', relatedDocs: [], render: () => '<p>Page</p>' });`;
  const fixture = await folderGraphSidecar(context, {
    "packages/app/vite.config.ts": config,
    "packages/app/config/vite.config.ts": config,
    [from]: target("App"),
    [to]: target("Registered"),
    "shared/split.ts": `import { Button, destination } from '#definition';
      export const Icons = { Close: Button }; export const Pages = { destination };`,
    [uiEntry]: `import { Icons } from '../../../shared/split'; export const Button = Icons.Close;`,
    [uiPage]: `import { Pages } from '../../../shared/split'; export default Pages.destination;`,
    [appEntry]: `import React from 'react'; import { defineScreen } from '@mokly/mokly'; import { Icons } from '../../../shared/split';
      export default defineScreen({ title: 'Wrapper', description: '', relatedDocs: [], render: () => <Icons.Close.Component/> });`,
    [link]: `import React from 'react'; import { defineScreen, MockLink, mockLink } from '@mokly/mokly'; import { Pages } from '../../../shared/split';
      const { destination } = Pages;
      export const deferred = mockLink(destination);
      export default defineScreen({ title: 'Link', description: '', relatedDocs: [], render: () => <MockLink to={destination}>Open</MockLink> });`,
  });
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [appEntry, link, uiEntry, uiPage],
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: {
        [appEntry]: app,
        [link]: app,
        [uiEntry]: central,
        [uiPage]: central,
      },
    },
  });
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  const definitions = await sidecar.call<Definitions>("describe", {
    generation,
  });
  const split = `; the import "#definition" gives "${from}" in the Storybook folder "${app}" and "${to}" in "${central}"`;
  const message = `referenced definition App page from ${from} is not exported by an entry module${split}`;
  assert.deepEqual(definitions.diagnostics, [
    {
      code: "unknown-link-definition",
      module: link,
      message: `${link}: ${message}`,
    },
  ]);
  await installBindings(sidecar, generation);
  await assert.rejects(
    sidecar.call("renderScreen", { generation, ...view(appEntry) }),
    {
      code: "render-failed",
      message: `${appEntry} export default (mobile, light): unexported component App button from ${from}${split}`,
    },
  );
  await assert.rejects(
    sidecar.call("renderScreen", { generation, ...view(link) }),
    {
      code: "unknown-link-definition",
      message: `${link} export default: ${message}`,
    },
  );
});

test("each graph renders with its own provider and the first graph's React", async (context) => {
  const styledEntry = "packages/app/specs/styled.mockup.tsx";
  const screen = `import React from 'react'; import { defineScreen } from '@mokly/mokly';
    import { same } from 'folder-native-react';
    import { Theme } from '../../../shared/context';
    function Screen() { const [value] = React.useState('hook');
      return <output>{[React.useContext(Theme), value, same(React)].join('|')}</output>; }
    export default defineScreen({ title: 'Screen', description: '', relatedDocs: [], render: () => <Screen/> });`;
  const fixture = await folderGraphSidecar(context, {
    [appEntry]: screen,
    [uiEntry]: screen,
    [styledEntry]: `import styled from 'styled-components';
      import { defineScreen } from '@mokly/mokly';
      const Badge = styled.output\`color:purple;\`;
      export default defineScreen({ title: 'Styled screen', description: '', relatedDocs: [],
        render: () => <Badge>App style</Badge> });`,
    "shared/context.ts": `import React from 'react'; export const Theme = React.createContext('missing provider');`,
    [renderer]: `import React from 'react'; import selection from '#selection'; import { Theme } from './context';
      export default ({ node }) => <Theme.Provider value={selection + ' provider'}>{node}</Theme.Provider>;`,
    "packages/app/config/vite.config.ts": `export default { resolve: { alias: [{ find: /^react$/, replacement: new URL('./selected/node_modules/react/index.js', import.meta.url).pathname }] } };`,
    "packages/app/vite.config.ts": `export default { resolve: { alias: [{ find: /^react(-dom)?$/, replacement: new URL('./unused-react.js', import.meta.url).pathname }] } };`,
    ...Object.fromEntries(
      ["app", "ui"].flatMap((name) => {
        const pkg = `packages/${name}/node_modules/folder-native-react`;
        return [
          [
            `${pkg}/package.json`,
            '{"name":"folder-native-react","main":"index.cjs"}',
          ],
          [
            `${pkg}/index.cjs`,
            `const React = require('react'); exports.same = value => value === React;`,
          ],
        ];
      }),
    ),
  });
  const selected = path.join(
    fixture.root,
    "packages/app/config/selected/node_modules/react",
  );
  await fs.mkdir(path.dirname(selected), { recursive: true });
  await fs.cp(path.resolve("node_modules/react"), selected, {
    recursive: true,
  });
  const { generation, compiled } = await fixture.compile({
    ...fixture.params,
    parts: [{ renderer }],
    entryFiles: [appEntry, uiEntry, styledEntry],
    fileParts: {
      [appEntry]: 0,
      [uiEntry]: 0,
      [styledEntry]: 0,
      [appStory]: 0,
      [uiStory]: 0,
    },
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: { [appEntry]: app, [uiEntry]: central, [styledEntry]: app },
    },
    moduleResolution: {
      ...fixture.params.moduleResolution,
      packageRoots: [path.dirname(path.dirname(selected)), path.resolve(".")],
    },
  });
  assert.equal(compiled.peers.react, path.join(selected, "index.js"));
  const sidecar = fixture.worker.sidecar;
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  for (const [file, label] of [
    [appEntry, "app"],
    [uiEntry, "central"],
  ] as const) {
    const result = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      ...view(file),
    });
    assert.equal(result.html, `<output>${label} provider|hook|true</output>`);
    assert.deepEqual(result.styles, []);
  }
  const styled = await sidecar.call<RenderResult>("renderScreen", {
    generation,
    ...view(styledEntry),
  });
  assert.match(styled.html, /<output[^>]*>App style<\/output>/);
  assert.ok(styled.styles.some(({ css }) => css.includes("color:purple")));
});
