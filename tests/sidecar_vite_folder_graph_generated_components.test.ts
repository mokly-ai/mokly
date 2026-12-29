import assert from "node:assert/strict";
import test from "node:test";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";

import {
  app,
  appStory,
  central,
  folderGraphSidecar,
  folderParts,
} from "./fixtures/storybook_folder_graphs.js";
import { currentDetail } from "./helpers/detail_files.js";
import { consumer } from "./helpers/mokly_serve.js";
import { installBindings } from "./helpers/sidecar.js";
import { build } from "./helpers/static_changes.js";

const element = (name: string, body: string) =>
  `import { jsx } from 'react/jsx-runtime';
    export ${name} { return jsx('b', { children: ${JSON.stringify(body)} }); }`;

/** A plugin that generates modules, with one virtual module of its own in each folder. */
const plugin = `export const generated = (folder) => ({
    name: 'fixture-generated',
    enforce: 'pre',
    resolveId(id) {
      if (id.startsWith('#')) return process.cwd() + '/shared/' + id.slice(1) + '-' + folder + '.tsx';
      if (id.startsWith('virtual:')) return '\\0' + id;
    },
    load(id) {
      if (id.endsWith('.svg?react')) return ${JSON.stringify(element("default function Icon()", "icon"))};
      if (id === '\\0virtual:badge') return ${JSON.stringify(element("function Badge()", "badge"))};
      if (id === '\\0virtual:folder')
        return ${JSON.stringify(element("function Folder()", "folder"))} + '// ' + folder;
    },
    transform(code, id) {
      if (/\\/(alias|decorated-alias)\\.tsx$/.test(id)) return code.replace('const', 'var');
      if (id.endsWith('/type.tsx')) return ${JSON.stringify(element("function Type()", "type"))};
      if (id.endsWith('/moved.tsx')) return "export { Moved } from './moved.tsx?inner';";
    },
  });`;

const main = (
  folder: string,
  root = "../../..",
) => `import { generated } from '${root}/plugin.ts';
  export default {
    framework: '@storybook/react-vite',
    viteFinal: (config) => ({
      ...config, plugins: [...(config.plugins ?? []), generated('${folder}')],
    }),
  };`;

const decorated = `import { Component } from 'react';
  const observer = (type: any, _context?: any) => type;
  `;

const component = {
  icon: ["Icon from '../../../shared/mark.svg?react'", "Icon"],
  badge: ["{ Badge } from 'virtual:badge'", "Badge"],
  before: ["{ Before } from '../../../shared/decorated'", "Before"],
  after: ["{ After } from '../../../shared/decorated'", "After"],
  moved: ["{ Moved } from '../../../shared/moved'", "Moved"],
  type: ["{ Type } from '../../../shared/type'", "Type"],
  folder: ["{ Folder } from 'virtual:folder'", "Folder"],
  alias: ["{ Alias } from '../../../shared/alias'", "Alias"],
  decoratedAlias: ["{ Alias } from '../../../shared/decorated-alias'", "Alias"],
} as const;

test("the page of a generated component lists the screens of each Storybook folder", async (context) => {
  const files: Record<string, string> = {
    "package.json": '{"type":"module"}',
    "tsconfig.json": JSON.stringify({
      compilerOptions: { experimentalDecorators: true, jsx: "react-jsx" },
    }),
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: ["ui", "app"].map((folder) => ({
        roots: [{ dir: `packages/${folder}/specs` }],
        storybook: `packages/${folder}/.storybook`,
      })),
    }),
    "plugin.ts": plugin,
    "shared/mark.svg": "<svg/>",
    "shared/alias.tsx": `import { Target } from '#target';
      export const Alias = Target;`,
    "shared/decorated-alias.tsx": `${decorated}
      import { Target } from '#decorated-target';
      @observer class Unused extends Component {}
      export const Alias = Target;`,
    "shared/type.tsx": "type Text = string; export type { Text as Type };",
    "shared/moved.tsx": "export function Moved() { return <b>moved</b>; }",
    "shared/decorated.tsx": `${decorated}
      @observer export class Before extends Component { render() { return <b>before</b>; } }
      export @observer class After extends Component { render() { return <b>after</b>; } }`,
  };
  for (const folder of ["ui", "app"]) {
    files[`packages/${folder}/.storybook/main.ts`] = main(folder);
    for (const name of ["target", "decorated-target"])
      files[`shared/${name}-${folder}.tsx`] =
        `export const Target = () => <b>${folder}</b>;`;
  }
  for (const [name, [source, used]] of Object.entries(component)) {
    files[`packages/ui/specs/${name}.stories.tsx`] = `import ${source};
      export default { title: '${name}', component: ${used} };
      export const Primary = {};`;
    for (const folder of ["ui", "app"])
      files[`packages/${folder}/specs/${name}-${folder}.mockup.tsx`] =
        `import { defineScreen } from '@mokly/mokly';
          import ${source};
          export default defineScreen({ title: '${name} ${folder}', description: '',
            render: () => <${used} /> });`;
  }
  const root = await consumer(context, files);
  const { output } = await build(
    root,
    ["--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  const users = Object.fromEntries(
    await Promise.all(
      Object.keys(component).map(async (name) => {
        const { workspace } = await currentDetail(output, name);
        const rows = workspace?.usedBy ?? [];
        return [name, rows.map(({ entryPath }) => entryPath).sort()] as const;
      }),
    ),
  );
  assert.deepEqual(users, {
    icon: ["icon-app", "icon-ui"],
    badge: ["badge-app", "badge-ui"],
    before: ["before-app", "before-ui"],
    after: ["after-app", "after-ui"],
    moved: ["moved-app", "moved-ui"],
    type: ["type-app", "type-ui"],
    // The virtual module has other code in each folder.
    folder: ["folder-ui"],
    // The authored file only forwards the component of its folder.
    alias: ["alias-ui"],
    decoratedAlias: ["decoratedAlias-ui"],
  });
});

test("a component of a virtual module names the files that import the module", async (context) => {
  const screen = "packages/ui/specs/uses-badge.mockup.tsx";
  const barrel = "shared/badges.ts";
  const fixture = await folderGraphSidecar(context, {
    "plugin.ts": plugin,
    [`${app}/main.ts`]: main("app"),
    [`${central}/main.ts`]: main("central", "../../../.."),
    [appStory]: `import { Badge } from 'virtual:badge';
      export default { component: Badge }; export const Primary = {};`,
    [barrel]: "export { Badge } from 'virtual:badge';",
    [screen]: `import { defineScreen } from '@mokly/mokly';
      import { Badge } from '../../../shared/badges';
      export default defineScreen({ title: 'Uses badge', description: '',
        render: () => <Badge /> });`,
  });
  const { sidecar } = fixture.worker;
  const { generation } = await fixture.compile({
    ...fixture.params,
    entryFiles: [screen],
    storiesFiles: [appStory],
    ...folderParts([central, app], { [screen]: central, [appStory]: app }),
  });
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation, {
    [`${appStory}#default`]: { path: "badge", title: "Badge" },
  });
  const { storyRegistrations } = await sidecar.call<Definitions>("describe", {
    generation,
  });
  assert.deepEqual(
    storyRegistrations?.map(({ modules }) => modules),
    [{ [app]: [appStory], [central]: [barrel] }],
  );
});
