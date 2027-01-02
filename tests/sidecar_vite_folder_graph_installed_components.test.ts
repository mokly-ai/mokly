import assert from "node:assert/strict";
import test from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  folderParts,
  uiStory,
} from "./fixtures/storybook_folder_graphs.js";
import { reactViteMain } from "./fixtures/storybook_vite.js";
import { currentDetail } from "./helpers/detail_files.js";
import { consumer } from "./helpers/mokly_serve.js";
import { installBindings } from "./helpers/sidecar.js";
import { build } from "./helpers/static_changes.js";

const packages = "packages/node_modules";
const jsx = "import { jsx } from 'react/jsx-runtime';\n";
const element = "(props) => jsx('b', { ...props })";
const manifest = (name: string, version = "1.0.0") =>
  JSON.stringify({ name, version, type: "module", main: "index.js" });

const libraries = {
  [`${packages}/fixture-library/package.json`]: manifest("fixture-library"),
  [`${packages}/fixture-library/index.js`]: `${jsx}import { memo } from 'react';
    export { Icon } from './icon.js';
    export function Button(props) { return jsx('b', { ...props }); }
    const Link = ${element};
    export { Link, Link as Action };
    export const Other = ${element};
    export const Menu = { Item: ${element} };
    export const Slots = { Current: ${element}, Next: ${element} };
    export const Row = ${element};
    export const MemoRow = memo(Row);
    const cached = ${element};
    export const getCached = () => cached;`,
  [`${packages}/fixture-library/icon.js`]: `${jsx}export const Icon = ${element};`,
  [`${packages}/fixture-barrel/package.json`]: manifest("fixture-barrel"),
  [`${packages}/fixture-barrel/index.js`]: `export { Button as BarrelButton, Link as BarrelLink } from 'fixture-library';
    export * from 'fixture-library/icon.js';
    import * as Library from 'fixture-library';
    export const Item = Library.Menu.Item;`,
  // An `import()` of this module gives the object, and no code can read its getter.
  [`${packages}/fixture-thenable/package.json`]: manifest("fixture-thenable"),
  [`${packages}/fixture-thenable/index.js`]: `${jsx}const library = {
      Button: ${element}, get broken() { throw new Error('read'); },
    };
    export const then = (resolve) => resolve(library);`,
  [`${packages}/fixture-common/package.json`]:
    '{"name":"fixture-common","version":"1.0.0","main":"index.js"}',
  [`${packages}/fixture-common/index.js`]:
    "exports.Card = require('./card.js');",
  [`${packages}/fixture-common/card.js`]: `const { jsx } = require('react/jsx-runtime');
    module.exports = ${element};`,
};

/**
 * The import and the component of a story and of a screen in its folder, then
 * those of a screen in the other folder.
 */
const matched = {
  direct: [
    "{ Button } from 'fixture-library'",
    "Button",
    "{ Button } from 'fixture-library'",
    "Button",
  ],
  alias: [
    "{ Action } from 'fixture-library'",
    "Action",
    "{ BarrelLink } from 'fixture-barrel'",
    "BarrelLink",
  ],
  star: [
    "{ Icon } from 'fixture-barrel'",
    "Icon",
    "{ Icon } from 'fixture-library'",
    "Icon",
  ],
  member: [
    "{ Item } from 'fixture-barrel'",
    "Item",
    "{ Menu } from 'fixture-library'",
    "Menu.Item",
  ],
  memo: [
    "{ MemoRow } from 'fixture-library'",
    "MemoRow",
    "{ Row } from 'fixture-library'",
    "Row",
  ],
  common: [
    "{ Card } from 'fixture-common'",
    "Card",
    "Card from 'fixture-common/card.js'",
    "Card",
  ],
  renamed: [
    "{ Renamed } from '../../shared/renamed'",
    "Renamed",
    "{ Other } from 'fixture-library'",
    "Other",
  ],
} as const;
const unmatched = {
  versions: [
    "{ Panel } from 'fixture-versions'",
    "Panel",
    "{ Panel } from 'fixture-versions'",
    "Panel",
  ],
  cached: [
    "{ getCached } from 'fixture-library'",
    "getCached()",
    "{ getCached } from 'fixture-library'",
    "getCached()",
  ],
  thenable: [
    "* as Thenable from 'fixture-thenable'",
    "Thenable.Button",
    "* as Thenable from 'fixture-thenable'",
    "Thenable.Button",
  ],
  replaced: [
    "{ Slots } from 'fixture-library'",
    "Slots.Current",
    "{ Slots } from 'fixture-library'; Slots.Current = Slots.Next",
    "Slots.Current",
  ],
} as const;

test("the page of an installed component lists the screens of each Storybook folder", async (context) => {
  const files: Record<string, string> = {
    ...libraries,
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: ["ui", "app"].map((folder) => ({
        roots: [{ dir: `packages/${folder}/specs` }],
        storybook: `packages/${folder}/.storybook`,
      })),
    }),
    "packages/shared/renamed.tsx": `import { Other } from 'fixture-library';
      export const Renamed = Other;`,
  };
  for (const [folder, version] of [
    ["ui", "1.0.0"],
    ["app", "2.0.0"],
  ] as const) {
    const versions = `packages/${folder}/node_modules/fixture-versions`;
    files[`packages/${folder}/.storybook/main.ts`] = reactViteMain;
    files[`${versions}/package.json`] = manifest("fixture-versions", version);
    files[`${versions}/index.js`] = `${jsx}export const Panel = ${element};`;
  }
  for (const [name, [storyImport, component, otherImport, other]] of [
    ...Object.entries(matched),
    ...Object.entries(unmatched),
  ]) {
    files[`packages/ui/specs/${name}.stories.tsx`] = `import ${storyImport};
        export default { title: '${name}', component: ${component} };
        export const Primary = {};`;
    for (const [folder, source, used] of [
      ["ui", storyImport, component],
      ["app", otherImport, other],
    ] as const)
      files[`packages/${folder}/specs/${name}-${folder}.mockup.tsx`] =
        `import { defineScreen } from '@mokly/mokly';
          import ${source};
          const Used = ${used};
          export default defineScreen({ title: '${name} ${folder}', description: '',
            render: () => <Used>content</Used> });`;
  }
  const root = await consumer(context, files);
  const result = await build(
    root,
    ["--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  const users = async (name: string) => {
    const { workspace } = await currentDetail(result.output, name);
    return workspace?.usedBy?.map(({ entryPath }) => entryPath).sort() ?? [];
  };
  for (const name of Object.keys(matched))
    assert.deepEqual(await users(name), [`${name}-app`, `${name}-ui`], name);
  for (const name of Object.keys(unmatched))
    assert.ok(!(await users(name)).includes(`${name}-app`), name);
});

test("an installed story component names its modules in the graphs of other folders only", async (context) => {
  const screen = "packages/ui/specs/uses-button.mockup.tsx";
  const fixture = await folderGraphSidecar(context, {
    ...libraries,
    [appStory]: `import { Button } from 'fixture-library';
      export default { component: Button }; export const Primary = {};`,
    [uiStory]: `import { Card } from 'fixture-common';
      export default { component: Card }; export const Primary = {};`,
    [screen]: `import { defineScreen } from '@mokly/mokly';
      import { BarrelButton } from 'fixture-barrel';
      export default defineScreen({ title: 'Uses button', description: '',
        render: () => <BarrelButton>content</BarrelButton> });`,
  });
  const { sidecar } = fixture.worker;
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [screen],
    ...folderParts([central, app], {
      [screen]: central,
      [uiStory]: central,
      [appStory]: app,
    }),
  });
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation, {
    [`${appStory}#default`]: { path: "button", title: "Button" },
    [`${uiStory}#default`]: { path: "card", title: "Card" },
  });
  const { storyRegistrations } = await sidecar.call<Definitions>("describe", {
    generation,
  });
  assert.deepEqual(
    storyRegistrations?.map(({ handle, identity, modules }) => ({
      handle,
      identity,
      modules,
    })),
    [
      {
        handle: `${appStory}#default`,
        identity: "opaque",
        modules: {
          [app]: [],
          [central]: [`${packages}/fixture-barrel/index.js`],
        },
      },
      {
        handle: `${uiStory}#default`,
        identity: "opaque",
        modules: { [central]: [] },
      },
    ],
  );
});
