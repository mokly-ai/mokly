import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundlePart } from "../../packages/mokly/src/generated/sidecar/BundlePart.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../../packages/mokly/src/generated/sidecar/RenderResult.js";
import { consumer } from "../helpers/mokly_serve.js";
import { bundleParams, installBindings } from "../helpers/sidecar.js";

import { renderGraphStory } from "./storybook_folder_graphs.js";
import { viteFixtureWorker } from "./vite/support.js";

/** The Storybook folder of the component package. */
export const ui = "packages/ui/.storybook";
/** The base folder of the app, whose part has no Storybook folder. */
export const site = "apps/site";
export const uiStory = "packages/ui/specs/ui.stories.tsx";
export const home = `${site}/specs/home.mockup.tsx`;

/** The part of the component package, with its Storybook folder. */
export const uiPart: BundlePart = { storybook: ui };

/** A part without a Storybook folder: its default folder does not exist. */
export function appPart(dir: string): BundlePart {
  return { storybook: `${dir}/.storybook`, dir };
}

function aliasList(aliases: Record<string, string>): string {
  return Object.entries(aliases)
    .map(
      ([find, file]) =>
        `{ find: ${JSON.stringify(find)}, replacement: fileURLToPath(new URL(${JSON.stringify(file)}, import.meta.url)) }`,
    )
    .join(", ");
}

/** A Storybook `main.ts` whose setup adds `aliases`, relative to its folder. */
export function storybookMain(aliases: Record<string, string>): string {
  return `import { fileURLToPath } from 'node:url';
    export default {
      framework: '@storybook/react-vite', stories: ['../specs/*.stories.tsx'],
      viteFinal(config) {
        const alias = config.resolve?.alias ?? [];
        return { ...config, resolve: { ...config.resolve, alias: [
          ...(Array.isArray(alias) ? alias : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }))),
          ...[${aliasList(aliases)}],
        ] } };
      },
    };`;
}

/** A Vite config with `aliases`, relative to its folder. */
export function viteConfig(aliases: Record<string, string>): string {
  return `import { fileURLToPath } from 'node:url';
    export default { resolve: { alias: [${aliasList(aliases)}] } };`;
}

/** A screen that renders `expression` in an `output` element. */
export function screen(expression: string, imports = ""): string {
  return `import React from 'react';
    import { defineScreen } from '@mokly/mokly';
    ${imports}
    export default defineScreen({ title: 'Screen', description: '', relatedDocs: [],
      render: () => <output>{${expression}}</output> });`;
}

export interface AppSetupFixture {
  root: string;
  worker: Awaited<ReturnType<typeof viteFixtureWorker>>;
  compile(settings: Partial<BundleParams>): Promise<BundleResult>;
  prepare(generation: string): Promise<void>;
  renderScreen(generation: string, file: string): Promise<RenderResult>;
  renderStory(generation: string, file: string): Promise<string>;
}

/** A Vite project whose parts the request of each test names. */
export async function appSetupSidecar(
  context: TestContext,
  files: Record<string, string>,
): Promise<AppSetupFixture> {
  const root = await consumer(context, {
    "package.json": '{"type":"module"}',
    ...files,
  });
  const worker = await viteFixtureWorker(context, root);
  return {
    root,
    worker,
    compile: (settings) =>
      worker.sidecar.call<BundleResult>(
        "bundle",
        bundleParams({ sourceRoot: root, vite: true, ...settings }),
      ),
    async prepare(generation) {
      await worker.sidecar.call("cssModules", { generation, classMaps: {} });
      await installBindings(worker.sidecar, generation);
    },
    renderScreen: (generation, file) =>
      worker.sidecar.call<RenderResult>("renderScreen", {
        generation,
        handle: `${file}#default`,
        entry: { path: "screen", title: "Screen" },
        props: {},
        viewport: "mobile",
        colorScheme: "light",
      }),
    renderStory: (generation, file) =>
      renderGraphStory(worker.sidecar, generation, file),
  };
}
