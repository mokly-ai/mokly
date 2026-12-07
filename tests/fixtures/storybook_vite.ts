import assert from "node:assert/strict";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderStoryResult } from "../../packages/mokly/src/generated/sidecar/RenderStoryResult.js";
import { consumer } from "../helpers/mokly_serve.js";
import { bundleParams, installBindings } from "../helpers/sidecar.js";
import { write } from "../helpers/static_changes.js";

import { viteFixtureWorker } from "./vite/support.js";

interface StorySidecar {
  root: string;
  params: BundleParams;
  worker: Awaited<ReturnType<typeof viteFixtureWorker>>;
  write(file: string, text: string): Promise<void>;
  compile(overrides?: Partial<BundleParams>): Promise<BundleResult>;
}

export const story = "packages/ui/specs/card.stories.tsx";
export const folder = "packages/ui/.storybook";
export const configFile = "tools/mokly.vite.mts";
export const reactViteMain =
  "export default { framework: '@storybook/react-vite' };";

export function storyMain(
  label: string,
  framework = "@storybook/react-vite",
  extra = "",
) {
  return `export default {
    framework: ${JSON.stringify(framework)},
    stories: ['../specs/*.stories.tsx'],
    viteFinal(config, { configType }) {
      return { ...config, plugins: [...(config.plugins ?? []), {
        name: 'fixture-copy',
        transform(code, id) {
          if (/(\\.stories|\\.mockup)\\.tsx$/.test(id))
            return code.replaceAll('__STORYBOOK_SETUP__', ${JSON.stringify(label)} + ':' + configType);
        },
      }] };
    },
    ${extra}
  };`;
}

export function storySource(
  expression = '"__STORYBOOK_SETUP__"',
  imports = "",
) {
  return `import React from 'react';
    ${imports}
    export default { render: () => <output>{${expression}}</output> };
    export const Primary = {};`;
}

export function storyProject(
  context: TestContext,
  files: Record<string, string> = {},
  defaultFolder = false,
) {
  return consumer(context, {
    ".gitignore": "node_modules/\n.context/\n",
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      roots: [
        {
          dir: path.posix.dirname(story),
          ...(!defaultFolder && { storybook: folder }),
        },
      ],
      review: { base: "fixture-base" },
    }),
    [story]: storySource(),
    [`${defaultFolder ? ".storybook" : folder}/main.ts`]: storyMain("merged"),
    ...files,
  });
}

export async function storySidecar(
  context: TestContext,
  files: Record<string, string> = {},
  defaultFolder = false,
): Promise<StorySidecar> {
  const root = await storyProject(context, files, defaultFolder);
  const worker = await viteFixtureWorker(context, root);
  const params = bundleParams({
    sourceRoot: root,
    compiler: "vite",
    entryFiles: [],
    renderer: null,
    storiesFiles: [story],
    ...(!defaultFolder && { storybookFolders: { [story]: folder } }),
  });
  return {
    root,
    params,
    worker,
    write: (file: string, text: string) => write(root, file, text),
    compile: (overrides = {}) =>
      worker.sidecar.call<BundleResult>("bundle", { ...params, ...overrides }),
  };
}

export async function renderStory(
  sidecar: Awaited<ReturnType<typeof viteFixtureWorker>>["sidecar"],
  result: BundleResult,
) {
  await sidecar.call("cssModules", {
    generation: result.generation,
    classMaps: {},
  });
  await installBindings(sidecar, result.generation);
  const rendered = await sidecar.call<RenderStoryResult>("renderStory", {
    generation: result.generation,
    storyId: `${story}#Primary`,
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.ok("html" in rendered, JSON.stringify(rendered));
  return rendered.html;
}
