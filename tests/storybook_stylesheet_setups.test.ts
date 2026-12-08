import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  css,
  folderStylesheets,
  optional,
  parts,
  postcss,
  ui,
  uiFolder,
  uiStylesheet,
  webFolder,
  webStylesheet,
} from "./fixtures/storybook_stylesheet_setups.js";
import { reactViteMain, storySource } from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import {
  component,
  generated,
  htmlScreen,
} from "./fixtures/vite_stylesheets.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { bundleParams } from "./helpers/sidecar.js";
import { build } from "./helpers/static_changes.js";

test("configured and declared stylesheets use root ownership, folder parents, and the first folder", async (context) => {
  const feature = `${ui}/feature`;
  const deep = `${feature}/deep`;
  const loose = `${feature}/loose`;
  const declared = "shared/declared.css";
  const rules = [
    [webStylesheet, "teal"],
    [uiStylesheet, "maroon"],
    [`${feature}/root.css`, "teal"],
    [`${deep}/deep.css`, "maroon"],
    [`${loose}/loose.css`, "maroon"],
  ] as const;
  const stylesheets = [
    { match: "**", stylesheets: rules.map(([file]) => file) },
  ];
  const root = await consumer(context, {
    ...folderStylesheets(),
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [
        ...parts,
        {
          roots: [{ dir: feature, files: ["feature.screen.html"] }],
          storybook: webFolder,
        },
        { roots: [{ dir: deep }], storybook: uiFolder },
        { roots: [{ dir: loose }] },
      ].map((part) => ({ ...part, stylesheets })),
    }),
    [`${ui}/specs/card.mockup.tsx`]: component("", "<p>Card</p>", declared),
    [`${feature}/feature.screen.html`]: htmlScreen,
    [`${deep}/deep.screen.html`]: htmlScreen,
    [`${loose}/loose.screen.html`]: htmlScreen,
    ...Object.fromEntries([...rules, [declared]].map(([file]) => [file, css])),
  });
  await build(
    root,
    ["--sidecars=1", "--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  for (const [file, color] of [...rules, [declared, "teal"]]) {
    const stylesheet = await generated(root, `styles/${file}`);
    assert.match(stylesheet, new RegExp(`color:\\s*${color}\\b`, "u"), file);
  }
  const card = await generated(root, "card/index.mobile.html");
  assert.match(card, /href="\.\.\/styles\/shared\/declared\.css"/u);
});

test("configured stylesheets with tied discovery roots use the unique parent or the fallback", async (context) => {
  const alternate = "packages/alternate/.storybook";
  const shared = "shared/specs";
  const nested = `${ui}/shared`;
  const rules = [
    [`${shared}/theme.css`, "teal"],
    [`${nested}/theme.css`, "maroon"],
  ] as const;
  const stories = [
    [uiFolder, [`${shared}/first.stories.tsx`]],
    [
      alternate,
      [`${shared}/second.stories.tsx`, `${nested}/third.stories.tsx`],
    ],
    ["packages/other/.storybook", [`${nested}/fourth.stories.tsx`]],
  ] as const;
  const stylesheets = [
    { match: "**", stylesheets: rules.map(([file]) => file) },
  ];
  const root = await consumer(context, {
    ...folderStylesheets(),
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [
        parts[0],
        ...stories.map(([storybook]) => ({ roots: [{}], storybook })),
      ].map((part) => ({ ...part, stylesheets })),
    }),
    ...Object.fromEntries(rules.map(([file]) => [file, css])),
    ...Object.fromEntries(
      stories.flatMap(([folder, files]) => [
        [
          `${folder}/main.ts`,
          `export default { framework: '@storybook/react-vite', stories: ${JSON.stringify(files.map((file) => path.posix.relative(folder, file)))} };`,
        ],
        ...files.map((file) => [file, storySource('"Story"')]),
      ]),
    ),
  });
  await build(
    root,
    ["--sidecars=1", "--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  for (const [file, color] of rules)
    assert.equal(
      await generated(root, `styles/${file}`),
      `.theme {\n  color: ${color};\n}\n`,
      file,
    );
});

test("a stylesheet request falls back when the deepest Storybook folders share a parent", async (context) => {
  const alternate = `${ui}/.storybook-alt`;
  const root = await consumer(context, {
    ...folderStylesheets(),
    [`${alternate}/main.ts`]: reactViteMain,
  });
  const { sidecar } = await viteFixtureWorker(context, root);
  const result = await sidecar.call<ViteCssResult>("transformViteCss", {
    setup: bundleParams({
      vite: true,
      sourceRoot: root,
      entryFiles: [],
      storiesFiles: [],
      renderer: null,
      viteInputs: {
        rebuildFiles: [],
        storybookFolders: [webFolder, uiFolder, alternate],
      },
    }),
    stylesheet: uiStylesheet,
    file: path.join(root, uiStylesheet),
  });
  assert.equal(result.text, ".theme { color: teal }");
});

test("a fresh or warm stylesheet request uses the same Storybook setup", async (context) => {
  const root = await consumer(context, {
    ...folderStylesheets(),
    [optional]: `import { defineMoklyVite } from '@mokly/mokly/vite';
      export default defineMoklyVite(({ storybookFolder, storybook }) => {
        if (storybookFolder === undefined) throw new Error('unexpected setup without a Storybook folder');
        return storybook();
      });`,
  });
  const params = bundleParams({
    vite: true,
    sourceRoot: root,
    entryFiles: [],
    storiesFiles: [],
    renderer: null,
    viteInputs: {
      rebuildFiles: [],
      storybookFolders: [webFolder, uiFolder],
      config: optional,
    },
  });
  const worker = await viteFixtureWorker(context, root);
  const transform = () =>
    worker.sidecar.call<ViteCssResult>("transformViteCss", {
      setup: params,
      stylesheet: uiStylesheet,
      file: path.join(root, uiStylesheet),
    });
  const fresh = await transform();
  assert.equal(fresh.text, ".theme { color: maroon }");
  await worker.replaceWorker();
  await worker.sidecar.call("bundle", params);
  assert.equal((await transform()).text, fresh.text);
});

test("Serve changes the selected setup when a standalone stylesheet's default folder appears", async (context) => {
  const stylesheet = "loose/site.css";
  const root = await consumer(context, {
    ...folderStylesheets(),
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [...parts, { roots: [{ dir: "loose" }] }].map((part) => ({
        ...part,
        stylesheets: [{ match: "**", stylesheets: [stylesheet] }],
      })),
    }),
    "loose/home.screen.html": htmlScreen,
    [stylesheet]: css,
    "postcss.config.cjs": postcss("olive"),
    ".context/new-storybook/main.ts": reactViteMain,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = async () => {
    const response = await fetch(
      `${url}/static/mokly-generated/styles/${stylesheet}`,
      { signal: running.signal },
    );
    assert.equal(response.status, 200);
    return response.text();
  };
  const before = await completed(url, running.signal, "home");
  assert.match(await read(), /color:\s*teal/u);
  await fs.rename(
    path.join(root, ".context/new-storybook"),
    path.join(root, ".storybook"),
  );
  await completed(url, running.signal, "home", fetch, {
    afterRevision: before.index.revision,
  });
  assert.match(await read(), /color:\s*olive/u);
  await running.close();
});
