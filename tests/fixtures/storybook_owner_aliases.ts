import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { consumer } from "../helpers/mokly_serve.js";
import { bundleParams, installBindings } from "../helpers/sidecar.js";
import type { startSidecar } from "../helpers/sidecar.js";

import {
  app,
  appStory,
  renderGraphStory,
  uiStory,
} from "./storybook_folder_graphs.js";
import { storySource } from "./storybook_vite.js";
import { viteFixtureWorker } from "./vite/support.js";

const ui = "packages/ui/.storybook";
const uiEntry = "packages/ui/src/index.tsx";
export const localPackage = "packages/ui/src/node_modules/fixture-local";

interface OwnerAliasFixture {
  root: string;
  params: BundleParams;
  replaceWorker(): Promise<void>;
  compile(): Promise<BundleResult>;
  render(
    result: BundleResult,
    file?: string,
    worker?: ReturnType<typeof startSidecar>,
  ): Promise<string>;
  transformStylesheet(stylesheet: string): Promise<ViteCssResult>;
}

function main(aliases: Record<string, string>, plugin = "") {
  return `import { resolve } from 'node:path';
    export default {
      framework: '@storybook/react-vite', stories: ['../specs/*.stories.tsx'],
      viteFinal(config) {
        const alias = config.resolve?.alias ?? [];
        return { ...config, resolve: { ...config.resolve, alias: [
          ...(Array.isArray(alias) ? alias : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }))),
          ...Object.entries(${JSON.stringify(aliases)}).map(([find, file]) => ({
            find, replacement: resolve(import.meta.dirname, file),
          })),
        ] }, plugins: [...(config.plugins ?? [])${plugin}] };
      },
    };`;
}

export async function ownerAliasSidecar(
  context: TestContext,
  source: string,
  {
    story = storySource("value", "import { value } from '@spike/ui';"),
    additionalOwners = [],
    appPlugin = "",
    extraFiles = {},
  }: {
    story?: string;
    additionalOwners?: string[];
    appPlugin?: string;
    extraFiles?: Record<string, string>;
  } = {},
): Promise<OwnerAliasFixture> {
  const root = await consumer(context, {
    "package.json": '{"type":"module"}',
    "packages/ui/package.json":
      '{"name":"@spike/ui","type":"module","exports":"./dist/index.js"}',
    "packages/ui/dist/index.js": 'export const value = "ui build";',
    "packages/shared/package.json":
      '{"name":"@spike/shared","type":"module","exports":"./index.tsx"}',
    "packages/shared/index.tsx": `import { createContext } from 'react';
      export const Value = createContext('default');`,
    "packages/shared/alternate.tsx": `import { createContext } from 'react';
      export const Value = createContext('default');`,
    [`${app}/main.ts`]: main(
      {
        "@": "../src",
        "fixture-local": "../src/Button.ts",
        "fixture-palette": "../src/palette.css",
      },
      appPlugin,
    ),
    [`${ui}/main.ts`]: main(
      {
        "@": "../src",
        "fixture-local": "../src/Button.ts",
        "fixture-palette": "../src/palette.css",
        "@spike/shared": "../../shared/alternate.tsx",
        lodash: "../src/lodash.ts",
      },
      `, { name: 'fixture-owner-button', transform(code, id) {
        if (id.replaceAll('\\\\', '/').endsWith('/packages/ui/src/Button.ts'))
          return code.replace('ui button', 'ui plugin button');
      } }`,
    ),
    ...Object.fromEntries(
      additionalOwners.map((folder) => [
        `${folder}/main.ts`,
        main({ "@": "../src" }),
      ]),
    ),
    "packages/app/src/Button.ts": 'export default "app button";',
    "packages/ui/src/Button.ts": 'export default "ui button";',
    "packages/app/src/palette.css": ".app { color: red }",
    "packages/ui/src/palette.css": ".ui { color: teal }",
    "packages/ui/src/lodash.ts": `export default { camelCase: () => 'owner alias' };`,
    [uiEntry]: source,
    [appStory]: story,
    [uiStory]: storySource("button", "import button from '@/Button';"),
    ...extraFiles,
  });
  const scope = path.join(root, "packages/node_modules/@spike");
  await fs.mkdir(scope, { recursive: true });
  for (const name of ["ui", "shared"])
    await fs.symlink(
      path.join(root, "packages", name),
      path.join(scope, name),
      "junction",
    );

  const worker = await viteFixtureWorker(context, root);
  const params = bundleParams({
    sourceRoot: root,
    vite: true,
    entryFiles: [],
    renderer: null,
    storiesFiles: [appStory, uiStory],
    storybookFolders: { [appStory]: app, [uiStory]: ui },
    viteInputs: {
      rebuildFiles: [],
      storybookFolders: [app, ui, ...additionalOwners],
    },
  });
  return {
    root,
    params,
    replaceWorker: worker.replaceWorker,
    compile: () =>
      worker.sidecar.call<BundleResult>("bundle", {
        ...params,
        capture: "serveEdit",
      }),
    async render(
      { generation }: BundleResult,
      file = appStory,
      sidecar = worker.sidecar,
    ) {
      await sidecar.call("cssModules", { generation, classMaps: {} });
      await installBindings(sidecar, generation);
      return renderGraphStory(sidecar, generation, file);
    },
    transformStylesheet: (stylesheet: string) =>
      worker.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: params,
        storybookFolder: app,
        stylesheet,
        file: path.join(root, stylesheet),
      }),
  };
}
