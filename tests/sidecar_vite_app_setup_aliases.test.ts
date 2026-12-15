import assert from "node:assert/strict";
import test from "node:test";

import { storySource } from "./fixtures/storybook_vite.js";
import {
  appPart,
  appSetupSidecar,
  home,
  screen,
  site,
  storybookMain,
  ui,
  uiPart,
  uiStory,
  viteConfig,
} from "./fixtures/vite_app_setups.js";

const button = (label: string) => `export default ${JSON.stringify(label)};`;
const reexport = `export { default as button } from '@/Button';`;

test("an app screen resolves the alias of a component package with the alias of the package's Storybook folder", async (context) => {
  const fixture = await appSetupSidecar(context, {
    "packages/ui/package.json": '{"name":"@fixture/ui","type":"module"}',
    [`${ui}/main.ts`]: storybookMain({ "@": "../src" }),
    "packages/ui/src/Button.ts": button("ui button"),
    "packages/ui/src/index.ts": reexport,
    [uiStory]: storySource("button", "import { button } from '../src/index';"),
    [`${site}/package.json`]: '{"name":"@fixture/site","type":"module"}',
    [`${site}/vite.config.ts`]: viteConfig({ "@": "./src" }),
    [`${site}/src/Button.ts`]: button("site button"),
    [home]: screen(
      "button",
      "import { button } from '../../../packages/ui/src/index';",
    ),
  });
  const { generation } = await fixture.compile({
    entryFiles: [home],
    storiesFiles: [uiStory],
    parts: [uiPart, appPart(site)],
    fileParts: { [uiStory]: 0, [home]: 1 },
  });
  await fixture.prepare(generation);
  assert.equal(
    (await fixture.renderScreen(generation, home)).html,
    "<output>ui button</output>",
  );
  assert.equal(
    await fixture.renderStory(generation, uiStory),
    "<output>ui button</output>",
  );
});

test("an app setup applies no owner alias of a repository-root Storybook folder to its own package", async (context) => {
  const rootStory = "specs/root.stories.tsx";
  const fixture = await appSetupSidecar(context, {
    ".storybook/main.ts": storybookMain({ "@": "../src" }),
    "src/Button.ts": button("root button"),
    [rootStory]: storySource("button", "import button from '@/Button';"),
    [`${site}/package.json`]: '{"name":"@fixture/site","type":"module"}',
    [`${site}/vite.config.ts`]: viteConfig({ "@": "./src" }),
    [`${site}/src/Button.ts`]: button("site button"),
    [`${site}/src/index.ts`]: reexport,
    [home]: screen("button", "import { button } from '../src/index';"),
  });
  const { generation } = await fixture.compile({
    entryFiles: [home],
    storiesFiles: [rootStory],
    parts: [{ storybook: ".storybook" }, appPart(site)],
    fileParts: { [rootStory]: 0, [home]: 1 },
  });
  await fixture.prepare(generation);
  assert.equal(
    (await fixture.renderScreen(generation, home)).html,
    "<output>site button</output>",
  );
  assert.equal(
    await fixture.renderStory(generation, rootStory),
    "<output>root button</output>",
  );
});

test("the split clause names the graph of an app setup by the base folder of its part", async (context) => {
  const target = (title: string) =>
    `import { defineComponent } from '@mokly/mokly';
    export const Button = defineComponent({ title: '${title} button', description: '', relatedDocs: [],
      propSchema: { type: 'object', properties: {}, additionalProperties: false }, render: () => null });`;
  const registered = (folder: string) => `${folder}/specs/registered.mockup.ts`;
  const wrapper = (folder: string) => `${folder}/specs/wrapper.mockup.tsx`;
  const packages = "packages/ui";
  const fixture = await appSetupSidecar(context, {
    [`${ui}/main.ts`]: storybookMain({ "#definition": "../target.tsx" }),
    [`${site}/vite.config.ts`]: viteConfig({ "#definition": "./target.tsx" }),
    [`${packages}/target.tsx`]: target("Package"),
    [`${site}/target.tsx`]: target("Site"),
    "shared/split.ts": `import { Button } from '#definition';
      export const Icons = { Close: Button };`,
    ...Object.fromEntries(
      [packages, site].flatMap((folder) => [
        [
          registered(folder),
          `import { Icons } from '../../../shared/split'; export const Button = Icons.Close;`,
        ],
        [
          wrapper(folder),
          screen(
            "<Icons.Close.Component/>",
            "import { Icons } from '../../../shared/split';",
          ),
        ],
      ]),
    ),
  });
  // The failing value and the registered definition take turns in the graph
  // of the app setup.
  for (const [failing, other, title, clause] of [
    [
      site,
      packages,
      "Site",
      `in the Vite setup of "${site}" and "${packages}/target.tsx" in "${ui}"`,
    ],
    [
      packages,
      site,
      "Package",
      `in the Storybook folder "${ui}" and "${site}/target.tsx" in the Vite setup of "${site}"`,
    ],
  ] as const) {
    await fixture.worker.replaceWorker();
    const parts = { [packages]: 0, [site]: 1 };
    const { generation } = await fixture.compile({
      entryFiles: [wrapper(failing), registered(other)],
      storiesFiles: [],
      parts: [uiPart, appPart(site)],
      fileParts: {
        [wrapper(failing)]: parts[failing],
        [registered(other)]: parts[other],
      },
    });
    await fixture.prepare(generation);
    await assert.rejects(fixture.renderScreen(generation, wrapper(failing)), {
      code: "render-failed",
      message: `${wrapper(failing)} export default (mobile, light): unexported component ${title} button from ${failing}/target.tsx; the import "#definition" gives "${failing}/target.tsx" ${clause}`,
    });
  }
});
