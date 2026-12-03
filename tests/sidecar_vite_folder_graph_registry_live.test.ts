import assert from "node:assert/strict";
import test from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { RenderStoryResult } from "../packages/mokly/src/generated/sidecar/RenderStoryResult.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
} from "./fixtures/storybook_folder_graphs.js";
import { installBindings } from "./helpers/sidecar.js";

const component = `import React from 'react'; import { defineComponent } from '@mokly/mokly';
  function button(title) {
    return defineComponent({ title, description: '', relatedDocs: [],
      propSchema: { type: 'object', properties: {}, additionalProperties: false },
      render: () => <button>{title}</button> });
  }`;

test("a story loader can use late modules and late members of evaluated modules, including on replay", async (context) => {
  const lazy = "packages/ui/specs/lazy.mockup.ts";
  const member = "packages/ui/specs/member.mockup.ts";
  const fixture = await folderGraphSidecar(context, {
    "shared/lazy.tsx": `${component}\nexport const Lazy = button('Lazy');`,
    "shared/members.tsx": `${component}\nimport selection from '#selection';
      const member = button('Member');
      export const Icons = {};
      export function populate() { Icons.Close = member; }
      if (selection === 'central') populate();`,
    [lazy]: `export { Lazy as default } from '../../../shared/lazy';`,
    [member]: `import { Icons } from '../../../shared/members';
      export default Icons.Close;`,
    [appStory]: `import React from 'react';
      import { Icons, populate } from '../../../shared/members';
      export default { title: 'Late definitions' };
      export const Primary = {
        loaders: [async () => {
          const { Lazy } = await import('../../../shared/lazy');
          populate();
          return { Lazy, Member: Icons.Close };
        }],
        render: (_, { loaded: { Lazy, Member } }) => <><Lazy.Component/><Member.Component/></>,
      };`,
  });
  const params = {
    ...fixture.params,
    entryFiles: [lazy, member],
    viteInputs: {
      ...fixture.params.viteInputs!,
      entryFolders: { [lazy]: central, [member]: central },
    },
  };
  const { generation, compiled, modules } = await fixture.compile(params);
  const exercise = async () => {
    const sidecar = fixture.worker.sidecar;
    await sidecar.call("cssModules", { generation, classMaps: {} });
    await installBindings(sidecar, generation);
    const result = await sidecar.call<RenderStoryResult>("renderStory", {
      generation,
      storyId: `${appStory}#Primary`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
    assert.ok("html" in result, JSON.stringify(result));
    assert.match(
      result.html,
      /<button>Lazy<\/button>.*<button>Member<\/button>/,
    );
    assert.deepEqual(
      result.instances.map(({ componentPath }) => componentPath),
      ["lazy", "member"],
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
});

test("query variants keep distinct definitions and the same physical source in one or several graphs", async (context) => {
  const source = "shared/variant.tsx";
  const full = "packages/ui/specs/full.mockup.ts";
  const compact = "packages/ui/specs/compact.mockup.ts";
  const screen = "packages/app/specs/query.mockup.tsx";
  const fixture = await folderGraphSidecar(context, {
    [source]: `${component}\nexport const Button = button('Continue');`,
    [full]: `export { Button as default } from '../../../${source}';`,
    [compact]: `export { Button as default } from '../../../${source}?compact';`,
    [screen]: `import React from 'react'; import { defineScreen } from '@mokly/mokly';
      import { Button as Full } from '../../../${source}';
      import { Button as Compact } from '../../../${source}?compact';
      export default defineScreen({ title: 'Query variants', description: '', relatedDocs: [],
        render: () => <><Full.Component/><Compact.Component/></> });`,
  });
  for (const screenFolder of [central, app]) {
    const { generation, modules } = await fixture.compile({
      ...fixture.params,
      entryFiles: [full, compact, screen],
      storiesFiles: [],
      storybookFolders: {},
      viteInputs: {
        ...fixture.params.viteInputs!,
        storybookFolders: [...new Set([central, screenFolder])],
        entryFolders: {
          [full]: central,
          [compact]: central,
          [screen]: screenFolder,
        },
      },
    });
    const sidecar = fixture.worker.sidecar;
    await sidecar.call("cssModules", { generation, classMaps: {} });
    const definitions = await sidecar.call<Definitions>("describe", {
      generation,
    });
    assert.deepEqual(definitions.diagnostics, []);
    assert.deepEqual(
      definitions.components.map(({ handle, sourcePath }) => [
        handle,
        sourcePath,
      ]),
      [
        [`${compact}#default`, source],
        [`${full}#default`, source],
      ],
    );
    assert.deepEqual(
      modules
        .filter(({ path }) => path.startsWith(source))
        .map(({ path }) => path),
      [source],
    );
    await installBindings(sidecar, generation);
    const result = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle: `${screen}#default`,
      entry: { path: "query", title: "Query variants" },
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
    assert.deepEqual(
      result.instances.map(({ componentPath }) => componentPath),
      ["full", "compact"],
    );
    if (screenFolder === central) await fixture.worker.replaceWorker();
  }
});
