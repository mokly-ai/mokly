import assert from "node:assert/strict";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundlePart } from "../../packages/mokly/src/generated/sidecar/BundlePart.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderStoryResult } from "../../packages/mokly/src/generated/sidecar/RenderStoryResult.js";
import { consumer } from "../helpers/mokly_serve.js";
import { bundleParams } from "../helpers/sidecar.js";

import { storySource } from "./storybook_vite.js";
import { viteFixtureWorker } from "./vite/support.js";

export const app = "packages/app/.storybook";
export const central = "packages/app/config/.storybook";
export const appStory = "packages/app/specs/app.stories.tsx";
export const uiStory = "packages/ui/specs/ui.stories.tsx";
export const shared = "shared/value.ts";
export const loose = "loose/loose.mockup.tsx";

function main(label: string, stories: string) {
  return `export default {
    framework: '@storybook/react-vite', stories: [${JSON.stringify(stories)}],
    env: (values) => ({ ...values, STORYBOOK_PRESET: ${JSON.stringify(label)} + '-preset' }),
    viteFinal(config) {
      process.env.MOKLY_FIXTURE_PRESET_SCOPE = ${JSON.stringify(label)};
      const file = (name) => new URL('./' + name, import.meta.url).pathname;
      const alias = config.resolve?.alias ?? [];
      return { ...config, resolve: { ...config.resolve, alias: [
        ...(Array.isArray(alias) ? alias : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }))),
        { find: '#selection', replacement: file('selection.ts') },
      ] }, plugins: [...(config.plugins ?? []), {
        name: 'fixture-folder',
        watchChange(id, { event }) {
          if (this.environment.name === 'client' && id.endsWith('/${app}/plugin.ts') && event === 'update')
            (globalThis.fixtureWatch ??= []).push(${JSON.stringify(label)});
        },
        transform(code, id) {
          if (!id.endsWith('/${shared}')) return;
          return 'import pluginValue from ' + JSON.stringify(file('plugin.ts')) + ';\\n' + code;
        },
      }] };
    },
  };`;
}

const preview = (label: string, mock: boolean) => `
  ${mock ? `import { sb } from 'storybook/test'; sb.mock(import('../../../shared/mocked.ts'));` : ""}
  const events = (globalThis.fixtureSetup ??= []);
  export const beforeAll = () => {
    events.push('setup:${label}');
    return () => { events.push('cleanup:${label}'); };
  };`;

export function sharedSource(revision: string) {
  return `import selection from '#selection';
    import { value } from './mocked';
    const counts = (globalThis.fixtureFolderCounts ??= {});
    const count = counts[selection] = (counts[selection] ?? 0) + 1;
    export const label = () => [selection, pluginValue, import.meta.env.STORYBOOK_VALUE,
      import.meta.env.STORYBOOK_PRESET, value(), count, ${JSON.stringify(revision)}].join('|');`;
}

export function folderGraphFiles() {
  const story = (file: string) =>
    storySource(
      `label() + '|' + globalThis.fixtureSetup.join(',')`,
      `import { label } from ${JSON.stringify(path.posix.relative(path.posix.dirname(file), shared))};`,
    );
  return {
    ".gitignore": "node_modules/\n.context/\n",
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [
        { roots: [{ dir: "loose" }, {}], storybook: { config: central } },
        { roots: [{ dir: "packages/app/specs" }], storybook: app },
      ],
      review: { base: "fixture-base" },
    }),
    [appStory]: story(appStory),
    [uiStory]: story(uiStory),
    [loose]: `import React from 'react';
      import { defineScreen } from '@mokly/mokly';
      import { label } from '../${shared}';
      export default defineScreen({ title: 'Loose', description: 'Loose entry', relatedDocs: [],
        render: () => <output>{label()}</output> });`,
    [shared]: sharedSource("initial"),
    "shared/mocked.ts": `export const value = () => 'real';`,
    "shared/__mocks__/mocked.ts": `export const value = () => 'app mock';`,
    [`${app}/main.ts`]: main("app", "../specs/*.stories.tsx"),
    [`${central}/main.ts`]: main("central", "../../../ui/specs/*.stories.tsx"),
    [`${app}/preview.ts`]: preview("app", true),
    [`${central}/preview.ts`]: preview("central", false),
    [`${app}/selection.ts`]: 'export default "app";',
    [`${central}/selection.ts`]: 'export default "central";',
    [`${app}/plugin.ts`]: 'export default "app plugin";',
    [`${central}/plugin.ts`]: 'export default "central plugin";',
    "packages/app/.env": "STORYBOOK_VALUE=app env\n",
    "packages/app/config/.env": "STORYBOOK_VALUE=central env\n",
  };
}

/**
 * The parts of a request whose files compile in the graphs of Storybook
 * folders: one part for each of `folders`, in order, and for each file of
 * `files` the part of its folder.
 */
export function folderParts(
  folders: readonly string[],
  files: Readonly<Record<string, string>>,
): { parts: BundlePart[]; fileParts: Record<string, number> } {
  return {
    parts: folders.map((storybook) => ({ storybook })),
    fileParts: Object.fromEntries(
      Object.entries(files).map(([file, folder]) => [
        file,
        folders.indexOf(folder),
      ]),
    ),
  };
}

interface FolderGraphFixture {
  root: string;
  worker: Awaited<ReturnType<typeof viteFixtureWorker>>;
  params: BundleParams;
  compile(settings?: BundleParams): Promise<BundleResult>;
}

export async function folderGraphSidecar(
  context: TestContext,
  files: Record<string, string> = {},
): Promise<FolderGraphFixture> {
  const root = await consumer(context, { ...folderGraphFiles(), ...files });
  const worker = await viteFixtureWorker(context, root);
  const params = bundleParams({
    sourceRoot: root,
    vite: true,
    entryFiles: [loose],
    storiesFiles: [appStory, uiStory],
    ...folderParts([central, app], {
      [loose]: central,
      [uiStory]: central,
      [appStory]: app,
    }),
    viteInputs: { rebuildFiles: [] },
  });
  return {
    root,
    worker,
    params,
    compile: (settings = params) =>
      worker.sidecar.call<BundleResult>("bundle", settings),
  };
}

export async function renderGraphStory(
  sidecar: Awaited<ReturnType<typeof viteFixtureWorker>>["sidecar"],
  generation: string,
  story: string,
) {
  const result = await sidecar.call<RenderStoryResult>("renderStory", {
    generation,
    storyId: `${story}#Primary`,
    props: {},
    viewport: "mobile",
    colorScheme: "light",
  });
  assert.ok("html" in result, JSON.stringify(result));
  return result.html;
}
