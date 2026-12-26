import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  css,
  folderColorMain,
  folderStylesheets,
  optional,
  parts,
  postcss,
  postcssMain,
  ui,
  uiFolder,
  uiStylesheet,
  web,
  webFolder,
  webStylesheet,
} from "./fixtures/storybook_stylesheet_setups.js";
import { storySource } from "./fixtures/storybook_vite.js";
import { viteFixtureWorker } from "./fixtures/vite/support.js";
import {
  component,
  generated,
  htmlScreen,
} from "./fixtures/vite_stylesheets.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import { bundleParams } from "./helpers/sidecar.js";
import { build } from "./helpers/static_changes.js";

test("configured and declared stylesheets take the setup of their owner part", async (context) => {
  const feature = `${ui}/feature`;
  const deep = `${feature}/deep`;
  const loose = `${feature}/loose`;
  const declared = "shared/declared.css";
  const uiOnly = `${web}/theme/ui-only.css`;
  const shared = [
    [webStylesheet, "teal"],
    [uiStylesheet, "maroon"],
    [`${feature}/root.css`, "teal"],
    [`${deep}/deep.css`, "maroon"],
    [`${loose}/loose.css`, "olive"],
  ] as const;
  const files = shared.map(([file]) => file);
  const rules = (stylesheets: string[]) => [{ match: "**", stylesheets }];
  const root = await consumer(context, {
    ...folderStylesheets(),
    "postcss.config.cjs": postcss("olive"),
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [
        { ...parts[0], stylesheets: rules(files) },
        { ...parts[1], stylesheets: rules([...files, uiOnly]) },
        {
          roots: [{ dir: feature, files: ["feature.screen.html"] }],
          storybook: webFolder,
          stylesheets: rules(files),
        },
        {
          roots: [{ dir: deep }],
          storybook: uiFolder,
          stylesheets: rules(files),
        },
        { roots: [{ dir: loose }], stylesheets: rules(files) },
      ],
    }),
    [`${ui}/specs/card.mockup.tsx`]: component("", "<p>Card</p>", declared),
    [`${feature}/feature.screen.html`]: htmlScreen,
    [`${deep}/deep.screen.html`]: htmlScreen,
    [`${loose}/loose.screen.html`]: htmlScreen,
    ...Object.fromEntries(
      [...files, uiOnly, declared].map((file) => [file, css]),
    ),
  });
  await build(
    root,
    ["--sidecars=1", "--no-changes", "--strict"],
    "plain",
    context.signal,
  );
  // Only the `ui` part links `uiOnly`, which lies in the setup folder of `web`.
  for (const [file, color] of [
    ...shared,
    [uiOnly, "maroon"],
    [declared, "maroon"],
  ]) {
    const stylesheet = await generated(root, `styles/${file}`);
    assert.match(stylesheet, new RegExp(`color:\\s*${color}\\b`, "u"), file);
  }
  const card = await generated(root, "card/index.mobile.html");
  assert.match(card, /href="\.\.\/styles\/shared\/declared\.css"/u);
});

test("configured stylesheets in tied discovery roots take the setup of the first tied part", async (context) => {
  const alternate = "packages/alternate/.storybook";
  const other = "packages/other/.storybook";
  const shared = "shared/specs";
  const nested = `${ui}/shared`;
  const rules = [
    [`${shared}/theme.css`, "maroon"],
    [`${nested}/theme.css`, "olive"],
  ] as const;
  const stories = [
    [uiFolder, [`${shared}/first.stories.tsx`]],
    [
      alternate,
      [`${shared}/second.stories.tsx`, `${nested}/third.stories.tsx`],
    ],
    [other, [`${nested}/fourth.stories.tsx`]],
  ] as const;
  const stylesheets = [
    { match: "**", stylesheets: rules.map(([file]) => file) },
  ];
  const root = await consumer(context, {
    ...folderStylesheets(),
    "packages/alternate/postcss.config.cjs": postcss("olive"),
    "packages/other/postcss.config.cjs": postcss("navy"),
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
    parts: [{ storybook: webFolder }, { storybook: uiFolder }],
    viteInputs: { rebuildFiles: [], config: optional },
  });
  const worker = await viteFixtureWorker(context, root);
  const transform = () =>
    worker.sidecar.call<ViteCssResult>("transformViteCss", {
      setup: params,
      owner: { kind: "part", index: 1 },
      stylesheet: uiStylesheet,
      file: path.join(root, uiStylesheet),
    });
  const fresh = await transform();
  assert.equal(fresh.text, ".theme { color: maroon }");
  await worker.replaceWorker();
  await worker.sidecar.call("bundle", params);
  assert.equal((await transform()).text, fresh.text);
});

for (const [owner, others] of [
  ["its owner part", parts],
  ["the only part", []],
] as const)
  test(`Serve changes the setup of a standalone stylesheet when the default folder of ${owner} appears`, async (context) => {
    const stylesheet = "loose/site.css";
    const root = await consumer(context, {
      ...folderStylesheets(),
      "mokly.config.json": JSON.stringify({
        compiler: "vite",
        parts: [...others, { roots: [{ dir: "loose" }] }].map((part) => ({
          ...part,
          stylesheets: [{ match: "**", stylesheets: [stylesheet] }],
        })),
      }),
      "loose/home.screen.html": htmlScreen,
      [stylesheet]: css,
      "postcss.config.cjs": postcss("olive"),
      ".context/new-storybook/main.ts": postcssMain("navy"),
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
    assert.match(await read(), /color:\s*olive/u);
    await fs.rename(
      path.join(root, ".context/new-storybook"),
      path.join(root, ".storybook"),
    );
    await completed(url, running.signal, "home", fetch, {
      afterRevision: before.index.revision,
    });
    assert.match(await read(), /color:\s*navy/u);
    await running.close();
  });

test("Serve changes the setup of an imported stylesheet when the link of the only default folder moves", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": '{"compiler":"vite","roots":[{"dir":"specs"}]}',
    "specs/home.mockup.tsx": `import React from "react";
      import { defineScreen } from "@mokly/mokly"; import "./home.css";
      export default defineScreen({ title: "Home", description: "",
        render: () => <p className="theme">Home</p> });`,
    "specs/home.css": css,
    "postcss.config.cjs": postcss("olive"),
    ".context/navy/main.ts": folderColorMain,
    ".context/teal/main.ts": folderColorMain,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const page = `${url}/static/mokly-generated/home/index.mobile.html`;
  const text = async (file: string | URL) =>
    (await fetch(file, { signal: running.signal })).text();
  const read = async () => {
    const links = (await text(page)).matchAll(/href="([^"]+\.css[^"]*)"/gu);
    const sheets = [...links].map(([, href]) => text(new URL(href!, page)));
    return (await Promise.all(sheets)).join("");
  };
  let { revision } = (await completed(url, running.signal, "home")).index;
  assert.match(await read(), /color:\s*olive/u);
  const settles = async (color: RegExp) => {
    do
      ({ revision } = (
        await completed(url, running.signal, "home", fetch, {
          afterRevision: revision,
        })
      ).index);
    while (!color.test(await read()));
  };
  const folder = path.join(root, ".storybook");
  await link(path.join(root, ".context/navy"), folder);
  await settles(/color:\s*navy/u);
  await fs.rm(folder);
  await link(path.join(root, ".context/teal"), folder);
  await settles(/color:\s*teal/u);
  await fs.rm(folder);
  await settles(/color:\s*olive/u);
  await running.close();
});
