import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { bundleParams, installBindings } from "../helpers/sidecar.js";

import { reactViteMain, storySource } from "./storybook_vite.js";
import { viteFixtureWorker } from "./vite/support.js";

export const web = "packages/web";
export const ui = "packages/ui";
export const renderer = "src/renderer.tsx";
export const rendererModule = "src/renderer.module.css";
export const webScreen = `${web}/specs/web.mockup.tsx`;
export const uiScreen = `${ui}/specs/ui.mockup.tsx`;
export const webStory = `${web}/specs/all.stories.tsx`;
export const uiStory = `${ui}/specs/preview.stories.tsx`;
export const legacyRoute = `styles/${renderer}.css`;
export const uiRoute = `styles/${ui}/dot-storybook/${renderer}.css`;
export const previewRoute = `styles/${ui}/dot-storybook/preview.ts.css`;
export const uiInk = `${ui}/.storybook/ink-value.css`;
export const assetRoute = "assets/src/renderer-mark.svg";

const storyStyle = "src/renderer-shared.css";
const rendererInk = "renderer-ink.css";

function main(styleFile = rendererInk) {
  return `export default {
    framework: '@storybook/react-vite',
    viteFinal(config) {
      const alias = config.resolve?.alias ?? [];
      return { ...config, resolve: { ...config.resolve, alias: [
        ...(Array.isArray(alias) ? alias : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }))),
        { find: '#renderer-style', replacement: new URL(${JSON.stringify(`./${styleFile}`)}, import.meta.url).pathname },
      ] } };
    },
  };`;
}

function screen(
  title: string,
  styles = "import '#renderer-style'; import '../../../src/entry.css';",
) {
  return `import React from 'react';
    import { defineScreen } from '@mokly/mokly';
    ${styles}
    export default defineScreen({ title: ${JSON.stringify(title)}, description: '', relatedDocs: [],
      render: () => <p>${title}</p> });`;
}

function rendererStyleProject(folders: string[]) {
  return {
    ".gitignore": "node_modules/\n.context/\n",
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: folders.map((folder) => ({
        renderer,
        roots: [{ dir: `${folder}/specs` }],
        storybook: `${folder}/.storybook`,
      })),
      review: { base: "fixture-base" },
    }),
  };
}

export function rendererStyleFiles(
  folders = [web, ui],
): Record<string, string> {
  return {
    ...rendererStyleProject(folders),
    [renderer]: `import React from 'react';
      import styles from './renderer.module.css';
      import './renderer-shared.css';
      import '#renderer-style';
      export default ({ node }) => <main className={styles.frame + ' renderer-ink'}>{node}</main>;`,
    [rendererModule]: '.frame { background-image: url("./renderer-mark.svg") }',
    "src/renderer-mark.svg":
      '<svg xmlns="http://www.w3.org/2000/svg"><title>Renderer mark</title></svg>',
    "src/entry.css": ".entry-only { display: block }",
    [storyStyle]: ".renderer-shared { display: block }",
    [`${web}/.storybook/main.ts`]: main(),
    [`${ui}/.storybook/main.ts`]: main(),
    [`${web}/.storybook/${rendererInk}`]: ".renderer-ink { color: teal }",
    [`${ui}/.storybook/${rendererInk}`]: '@import "./ink-value.css";',
    [uiInk]: ".renderer-ink { color: maroon }",
    [`${ui}/vite.config.ts`]:
      'export default { css: { transformer: "lightningcss" } };',
    [`${ui}/.storybook/preview.ts`]: `import '../../../${rendererModule}';`,
    [webScreen]: screen("Web"),
    [uiScreen]: screen("UI"),
    [webStory]: storySource('"Web story"'),
    [uiStory]: storySource('"UI story"', `import '../../../${storyStyle}';`),
  };
}

export function aliasedRendererStyleFiles(
  webStyle: "css" | "js",
): Record<string, string> {
  const webStyleFile = webStyle === "css" ? rendererInk : "renderer-stub.js";
  return {
    ...rendererStyleProject([web, ui]),
    [renderer]: `import React from 'react';
      import '#renderer-style';
      export default ({ node }) => <main className="renderer-ink">{node}</main>;`,
    [`${web}/.storybook/main.ts`]: main(webStyleFile),
    [`${ui}/.storybook/main.ts`]: main(),
    [`${web}/.storybook/${webStyleFile}`]:
      webStyle === "css" ? ".renderer-ink { color: teal }" : "export {};",
    [`${ui}/.storybook/${rendererInk}`]: ".renderer-ink { color: maroon }",
    [webScreen]: screen("Web", ""),
    [uiScreen]: screen("UI", ""),
  };
}

export function rendererRouteFiles(
  folders: Record<string, string>,
): Record<string, string> {
  const entries = Object.entries(folders);
  const files: Record<string, string> = {
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: entries.map(([name, storybook]) => ({
        renderer,
        roots: [{ dir: `specs/${name}` }],
        storybook,
      })),
    }),
    [renderer]: `import React from 'react';
      import './renderer.css';
      export default ({ node }) => <main className="renderer-ink">{node}</main>;`,
    "src/renderer.css": ".renderer-ink { color: maroon }",
  };
  for (const [name, folder] of entries) {
    files[`${folder}/main.ts`] = reactViteMain;
    files[`specs/${name}/${name}.mockup.tsx`] = screen(name, "");
  }
  return files;
}

export async function replayRendererClasses(
  context: TestContext,
  root: string,
) {
  const folders = [`${web}/.storybook`, `${ui}/.storybook`];
  const params = bundleParams({
    vite: true,
    sourceRoot: root,
    parts: [{ renderer }],
    entryFiles: [webScreen, uiScreen],
    storiesFiles: [webStory, uiStory],
    storybookFolders: { [webStory]: folders[0]!, [uiStory]: folders[1]! },
    viteInputs: {
      storybookFolders: folders,
      entryFolders: { [webScreen]: folders[0]!, [uiScreen]: folders[1]! },
      rebuildFiles: [],
    },
  });
  const worker = await viteFixtureWorker(context, root);
  const { generation, compiled, modules } =
    await worker.sidecar.call<BundleResult>("bundle", params);
  const folderGraphs = {};
  for (const folder of folders) {
    const { classMap, namedExports } = await worker.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup: { ...params, entryFiles: [], storiesFiles: [] },
        storybookFolder: folder,
        stylesheet: rendererModule,
        file: path.join(root, rendererModule),
      },
    );
    Object.assign(folderGraphs, {
      [folder]: {
        classMaps: { [rendererModule]: classMap },
        namedExports: { [rendererModule]: namedExports },
      },
    });
  }
  await worker.replaceWorker();
  await fs.rm(path.join(root, "src"), { recursive: true });
  const { sidecar } = worker;
  await sidecar.call("restoreGeneration", {
    generation,
    compiled,
    modules,
    params,
  });
  await sidecar.call("cssModules", { generation, classMaps: {}, folderGraphs });
  await installBindings(sidecar, generation);
  const classes = [];
  for (const [file, entry, title] of [
    [webScreen, "web", "Web"],
    [uiScreen, "ui", "UI"],
  ] as const) {
    const { html } = await sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle: `${file}#default`,
      props: {},
      viewport: "mobile",
      colorScheme: "light",
      entry: { path: entry, title },
    });
    classes.push(rendererClass(html));
  }
  assert.deepEqual(sidecar.operations, []);
  return classes;
}

export function stylesheetLinks(html: string) {
  return [
    ...html.matchAll(/<link rel="stylesheet" href="\.\.\/([^"]+)"/gu),
  ].map(([, link]) => link);
}

export function rendererClass(html: string) {
  const match = /<main class="(mokly_[\w-]+_frame) renderer-ink">/u.exec(html);
  if (!match) throw new Error(`Missing renderer class in ${html}`);
  return match[1]!;
}

export function moduleRoute(module: string) {
  return `styles/${module}.css`;
}

export function stylesheetAsset(route: string, css: string) {
  const url = /url\("?([^")]+)"?\)/u.exec(css)?.[1];
  return (
    url && path.posix.normalize(path.posix.join(path.posix.dirname(route), url))
  );
}
