import { reactViteMain } from "./storybook_vite.js";
import { htmlScreen } from "./vite_stylesheets.js";

export const web = "packages/web";
export const ui = `${web}/ui`;
export const webFolder = `${web}/web-storybook`;
export const uiFolder = `${ui}/.storybook`;
export const webStylesheet = `${web}/theme/web.css`;
export const uiStylesheet = `${ui}/theme/ui.css`;
export const optional = "mokly.vite.mjs";
export const css = ".theme { color: fixture-color }";

export const parts = [
  { roots: [{ dir: `${web}/specs` }], storybook: webFolder },
  { roots: [{ dir: `${ui}/specs` }], storybook: uiFolder },
];

/** A PostCSS plugin, as source text, that writes the color of a source expression for the fixture color. */
function colorPlugin(value: string) {
  return `{ postcssPlugin: 'fixture-folder-color',
    Declaration(declaration) {
      if (declaration.value === 'fixture-color') declaration.value = ${value};
    },
  }`;
}

export function postcss(color: string) {
  return `module.exports = { plugins: [${colorPlugin(JSON.stringify(color))}] };`;
}

/** A Storybook `main.ts` whose setup writes `color` with an inline PostCSS config. */
export function postcssMain(color: string) {
  return mainWithColor(JSON.stringify(color));
}

function mainWithColor(value: string) {
  return `import fs from 'node:fs'; import path from 'node:path';
  export default {
    framework: '@storybook/react-vite',
    viteFinal: (config, { configDir }) => ({ ...config, css: { ...config.css, postcss: { plugins: [${colorPlugin(value)}] } } }),
  };`;
}

/** A Storybook `main.ts` that writes the name of its real folder as the color. */
export const folderColorMain = mainWithColor(
  "path.basename(fs.realpathSync(configDir))",
);

export function folderStylesheets() {
  return {
    "package.json": '{"type":"module"}',
    [`${web}/postcss.config.cjs`]: postcss("teal"),
    [`${ui}/postcss.config.cjs`]: postcss("maroon"),
    [`${webFolder}/main.ts`]: reactViteMain,
    [`${uiFolder}/main.ts`]: reactViteMain,
    [`${web}/specs/web.screen.html`]: htmlScreen,
    [`${ui}/specs/ui.screen.html`]: htmlScreen,
    [webStylesheet]: css,
    [uiStylesheet]: css,
  };
}
