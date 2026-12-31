import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import {
  link,
  nativeParams,
  nativeRoot,
  packageAt,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";
import { build, git } from "./helpers/static_changes.js";

const skins = ["a", "b", "c", "d", "e", "f", "g", "h"].map(
  (name) => [`lib/${name}.css`, `.${name} { color: red }`] as const,
);

/** A project whose folder `lib` has each stylesheet, and whose `links` lead to `lib`. */
async function project(
  context: TestContext,
  files: Record<string, string>,
  links: readonly string[],
) {
  const root = await nativeRoot(context);
  for (const [file, text] of [...skins, ...Object.entries(files)])
    await write(path.join(root, file), text);
  for (const name of links)
    await link(path.join(root, "lib"), path.join(root, name));
  await link(path.join(root, "lib/a.css"), path.join(root, "one.css"), "file");
  for (const name of ["vite", "sass", "tailwindcss", "@tailwindcss/vite"])
    await link(
      path.resolve("node_modules", name),
      path.join(root, "node_modules", name),
    );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const setup = nativeParams(
    root,
    { vite: true, entryFiles: [] },
    { packageRoots: [root, path.resolve(".")] },
  );
  return {
    root,
    sidecar,
    setup,
    async links(stylesheet: string) {
      const { importLinks } = await sidecar.call<ViteCssResult>(
        "transformViteCss",
        { setup, stylesheet, file: path.join(root, stylesheet) },
      );
      return importLinks;
    },
  };
}

const alias = (transformer: string) => `export default {
  css: { transformer: "${transformer}" },
  resolve: { alias: {
    "@lib": import.meta.dirname + "/aliased",
    "@real": import.meta.dirname + "/lib",
  } },
};`;

for (const transformer of ["postcss", "lightningcss"])
  test(`a stylesheet of ${transformer} names each way of an import through a link`, async (context) => {
    const { root, links } = await project(
      context,
      {
        "vite.config.mjs": alias(transformer),
        "styles/main.css": `@import "./near/a.css";
@import url("../media/b.css") layer(base) screen;
@import "beside/c.css";
@import "@lib/d.css";
@import "/url/e.css";
@import "/f.css";
@import "../one.css";
@import "#mapped";
@import "../suffix.css";
@import "./nested.css";`,
        "lib/plain": ".plain { color: red }",
        "package.json": JSON.stringify({
          imports: { "#mapped": "./mapped/h.css" },
        }),
        "styles/nested.css": '@import "../deep/g.css";',
      },
      [
        "styles/near",
        "styles/beside",
        "media",
        "aliased",
        "url",
        "public",
        "deep",
        "mapped",
      ],
    );
    const suffix = path.join(root, "suffix.css");
    await link(path.join(root, "lib/plain"), suffix, "file");
    assert.deepEqual(await links("styles/main.css"), [
      "aliased/d.css",
      "deep/g.css",
      "mapped/h.css",
      "media/b.css",
      "one.css",
      "public/f.css",
      "styles/beside/c.css",
      "styles/near/a.css",
      "suffix.css",
      "url/e.css",
    ]);
  });

test("a stylesheet import that needs no link names none", async (context) => {
  const { root, links } = await project(
    context,
    {
      "vite.config.mjs": alias("postcss"),
      "styles/main.css": `/* @import "../unused/a.css"; */
@import /* "../unused/b.css" */ "../lib/c.css";
@import "@real/d.css";
@import "kit/kit.css";
@import "/public.css";
.text::before { content: '@import "../unused/e.css"'; }`,
      "public.css": ".public { color: red }",
    },
    ["unused"],
  );
  const top = path.join(root, "public.css");
  await link(top, path.join(root, "public/public.css"), "file");
  await packageAt(path.join(root, "packages/kit"), "kit", "");
  await write(path.join(root, "packages/kit/kit.css"), ".kit { color: red }");
  for (const name of ["node_modules/kit", "styles/kit"])
    await link(path.join(root, "packages/kit"), path.join(root, name));
  assert.equal(await links("styles/main.css"), undefined);
});

test("a Sass stylesheet names the file that a link leads to", async (context) => {
  const { root, links } = await project(
    context,
    {
      "lib/_part.scss": ".part { color: red }",
      "lib/_index.scss": ".index { color: red }",
      // Vite looks up each CSS file that the text of a file in another folder names.
      "nested/_part.scss": `// @import "../unused/b.css";
@if false { @import "../unused/b.css"; }`,
      "packed/package.json": '{ "style": "theme.scss" }',
      "packed/theme.scss": ".theme { color: red }",
      "styles/main.scss": `// @use "../unused/a";
@use "../nested/part" as nested;
@use "../lib/b.css" as direct;
@use "../packed";
@use "../partial/part";
@use "../folder";
@use "../plain/a";`,
    },
    ["partial", "folder", "plain", "unused"],
  );
  await fs.rename(path.join(root, "packed"), path.join(root, "real"));
  await link(path.join(root, "real"), path.join(root, "packed"));
  assert.deepEqual(await links("styles/main.scss"), [
    "folder/_index.scss",
    "packed/theme.scss",
    "partial/_part.scss",
    "plain/a.css",
  ]);
});

test("Tailwind names each way of its own stylesheet imports", async (context) => {
  const { links } = await project(
    context,
    {
      "vite.config.mjs": `import tailwindcss from "@tailwindcss/vite";
export default {
  plugins: [tailwindcss()],
  resolve: { alias: {
    "@lib": import.meta.dirname + "/aliased",
    "./plain.css": import.meta.dirname + "/unused/plain.txt",
  } },
};`,
      "lib/plain.txt": ".plain { color: red }",
      "styles/plain.css": '@import "../lib/plain.txt";',
      "styles/main.css": `/* @import "../unused/a.css"; */
@import "../media/b.css" layer(base);
@import "@lib/c.css";
@import "../lib/d.css";
@import "./plain.css";
@reference "../reference/e.css";
@tailwind utilities;`,
    },
    ["media", "aliased", "reference", "unused"],
  );
  assert.deepEqual(await links("styles/main.css"), [
    "aliased/c.css",
    "media/b.css",
    "reference/e.css",
  ]);
});

test("a module that imports the text of a stylesheet keeps its links", async (context) => {
  const { root, setup, sidecar } = await project(
    context,
    {
      "entry.mjs": 'export { default } from "./main.css?inline";',
      "main.css": '@import "./media/a.css";',
    },
    ["media"],
  );
  const bundle = async () =>
    (
      await sidecar.call<BundleResult>("bundle", {
        ...setup,
        entryFiles: ["entry.mjs"],
      })
    ).compiled.importLinks;
  assert.deepEqual(await bundle(), ["media/a.css"]);
  await write(
    path.join(root, "entry.mjs"),
    'export { default as text } from "./main.css?inline";',
  );
  assert.deepEqual(await bundle(), ["media/a.css"]);
});

test("a build warns for the ignored link of a configured stylesheet import", async (context) => {
  const root = await nativeRoot(context);
  await link(path.resolve("node_modules"), path.join(root, "node_modules"));
  for (const [file, text] of [
    [".gitignore", "node_modules\n.context\n/linked\n"],
    [
      "mokly.config.json",
      JSON.stringify({
        compiler: "vite",
        review: { base: "fixture-base" },
        stylesheets: [{ match: "**", stylesheets: ["styles/main.css"] }],
      }),
    ],
    ["specs/home.screen.html", "---\ntitle: Home\n---\n<p>Home</p>"],
    ["lib/a.css", ".a { color: red }"],
    ["lib/b.css", ".b { color: red }"],
    ["styles/main.css", '@import "../lib/a.css";'],
  ] as const)
    await write(path.join(root, file), text);
  await git(root, "init", "-q", "-b", "fixture-base");
  await git(root, "config", "user.name", "Mokly Test");
  await git(root, "config", "user.email", "test@example.com");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "base");
  for (const name of ["linked", "tracked"])
    await link(path.join(root, "lib"), path.join(root, name));
  await write(
    path.join(root, "styles/main.css"),
    '@import "../linked/a.css";\n@import "../tracked/b.css";',
  );
  const { stderr } = await build(root, [], "plain");
  assert.equal(
    stderr,
    '[mokly/warning] configuration "mokly.config.json": module linked/a.css is ignored by Git, so a later base cannot load it\n',
  );
});
