import path from "node:path";

import { folder, story, storyProject } from "./storybook_vite.js";

const specs = path.posix.dirname(story);
const responses = "google-fonts.cjs";
export const screen = `${specs}/fonts.mockup.tsx`;
export const fontSources = {
  [`${specs}/regular.woff2`]: "regular font bytes",
  [`${specs}/bold.woff2`]: "bold font bytes",
};

const googleCss = (family: string, file: string) =>
  `@font-face { font-family: '${family}'; font-weight: 400; src: url(https://fonts.gstatic.com/${file}.woff2); }`;

export function fontFixture(
  context: Parameters<typeof storyProject>[0],
  variables = false,
) {
  return storyProject(context, {
    [`${folder}/main.ts`]: `import { fileURLToPath } from 'node:url';
      export default {
        framework: { name: '@storybook/nextjs-vite', options: {
          nextConfigPath: fileURLToPath(new URL('../next.config.mjs', import.meta.url)),
        } },
        stories: ['../specs/*.stories.tsx'],
      };`,
    [`${path.posix.dirname(folder)}/next.config.mjs`]: "export default {};\n",
    [responses]: `module.exports = ${JSON.stringify({
      "https://fonts.googleapis.com/css2?family=Open+Sans:wght@400&display=swap":
        googleCss("Open Sans", "open-sans-latin") +
        googleCss("Open Sans", "open-sans-cyrillic"),
      "https://fonts.googleapis.com/css2?family=Roboto+Mono:wght@400&display=swap":
        googleCss("Roboto Mono", "roboto-mono"),
      "https://fonts.googleapis.com/css2?family=Roboto:wght@400&display=swap":
        googleCss("Roboto", "roboto"),
    })};`,
    ...fontSources,
    [`${specs}/fonts.tsx`]: `import React from 'react';
      import { Open_Sans, Roboto_Mono, Roboto } from 'next/font/google';
      import localFont from 'next/font/local';
      const google = Open_Sans({ weight: '400', subsets: ['latin']${
        variables ? ", variable: '--fixture-google-font'" : ""
      } });
      const inline = Roboto_Mono({ weight: '400', subsets: ['latin'] });
      const unused = Roboto({ weight: '400', subsets: ['latin'] });
      const local = localFont({
        src: [{ path: './regular.woff2', weight: '400' }, { path: './bold.woff2', weight: '700' }],
        variable: '--fixture-font',
      });
      export const Fonts = () => <section>
        <p className={${variables ? "google.className + ' ' + google.variable" : "google.className"}}>Google</p>
        <p className={local.className + ' ' + local.variable} style={local.style}>Local</p>
      </section>;
      export const Inline = () => <p style={inline.style}>Inline</p>;
      export const Plain = () => <p data-font={unused.style.fontFamily}>Plain</p>;`,
    [story]: `import { Fonts, Inline, Plain } from './fonts';
      export default { render: Fonts };
      export const Primary = {};
      export const InlineStyle = { render: Inline };
      export const WithoutFonts = { render: Plain };`,
    [screen]: `import { defineScreen } from '@mokly/mokly';
      import { Fonts } from './fonts';
      export default defineScreen({ path: 'fonts', title: 'Fonts', description: '', render: Fonts });`,
  });
}

export function fontEnvironment(root: string): NodeJS.ProcessEnv {
  return { NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(root, responses) };
}
