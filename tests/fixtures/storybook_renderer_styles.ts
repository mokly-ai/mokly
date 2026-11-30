import path from "node:path";

import { storySource } from "./storybook_vite.js";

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

function main() {
  return `export default {
    framework: '@storybook/react-vite',
    viteFinal(config) {
      const alias = config.resolve?.alias ?? [];
      return { ...config, resolve: { ...config.resolve, alias: [
        ...(Array.isArray(alias) ? alias : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }))),
        { find: '#renderer-style', replacement: new URL('./renderer-ink.css', import.meta.url).pathname },
      ] } };
    },
  };`;
}

function screen(title: string) {
  return `import React from 'react';
    import { defineScreen } from '@mokly/mokly';
    import '#renderer-style';
    import '../../../src/entry.css';
    export default defineScreen({ title: ${JSON.stringify(title)}, description: '', relatedDocs: [],
      render: () => <p>${title}</p> });`;
}

export function rendererStyleFiles(
  folders = [web, ui],
): Record<string, string> {
  return {
    ".gitignore": "node_modules/\n.context/\n",
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      vite: true,
      renderer,
      roots: folders.map((folder) => ({
        dir: `${folder}/specs`,
        storybook: `${folder}/.storybook`,
      })),
      review: { base: "fixture-base" },
    }),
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
    [`${web}/.storybook/renderer-ink.css`]: ".renderer-ink { color: teal }",
    [`${ui}/.storybook/renderer-ink.css`]: '@import "./ink-value.css";',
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
