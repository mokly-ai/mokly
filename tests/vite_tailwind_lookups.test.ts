import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { viteFixture, viteFixtureWorker } from "./fixtures/vite/support.js";
import { pkg, probe, sides, workspace } from "./fixtures/vite_workspace.js";
import {
  build,
  git,
  staticComparisonRoots,
  write,
} from "./helpers/static_changes.js";

const tailwind =
  'import tailwindcss from "@tailwindcss/vite"; export default { plugins: [tailwindcss()] };';
const stylesheet = "src/site.css";

const utility = (name: string) =>
  `export default ({ addUtilities }) => addUtilities({ ".${name}": { color: "teal" } });`;

const screen = (columns: number) => `
  import { defineScreen } from "@mokly/mokly";
  import "./site.css";
  export const screen = defineScreen({
    path: "vite", title: "Vite", description: "",
    render: () => <p className="grid-cols-${columns}">Columns</p>,
  });
`;

test("Changes renders a base whose stylesheet imports Tailwind from the selected installation", async (context) => {
  const { root } = await viteFixture(context);
  await fs.rm(path.join(root, "src"), { recursive: true });
  for (const [file, text] of [
    [".gitignore", "node_modules\n.context\n"],
    [
      "mokly.config.json",
      JSON.stringify({
        compiler: "vite",
        roots: [{ dir: "src" }],
        review: { base: "fixture-base" },
      }),
    ],
    ["vite.config.ts", tailwind],
    [stylesheet, '@import "tailwindcss" source(none);\n@source "./";'],
    ["src/screen.mockup.tsx", screen(3)],
  ] as const)
    await write(root, file, text);
  await git(root, "init", "-q");
  await git(root, "config", "user.name", "Mokly Test");
  await git(root, "config", "user.email", "test@example.com");
  await git(root, "add", ".");
  await git(root, "commit", "-qm", "three columns");
  await git(root, "branch", "fixture-base");
  await write(root, "src/screen.mockup.tsx", screen(4));
  await git(root, "commit", "-qam", "four columns");

  const { index, output, stderr } = await build(root);
  assert.ok(index.comparisonUrl, stderr);
  assert.deepEqual(
    index.screens.map(({ path, changes }) => ({ path, ...changes })),
    [{ path: "vite", status: "ready", included: true, kind: "changed" }],
  );
  const roots = staticComparisonRoots(index.comparisonUrl);
  for (const [side, columns] of [
    ["before", 3],
    ["after", 4],
  ] as const) {
    const css = await fs.readFile(
      path.join(output, roots[side], "styles/src/screen.mockup.tsx.css"),
      "utf8",
    );
    assert.deepEqual(css.match(/\.grid-cols-\d/gu), [`.grid-cols-${columns}`]);
  }
});

async function transform(
  context: TestContext,
  { params }: Awaited<ReturnType<typeof workspace>>,
  side: (typeof sides)[number],
) {
  const setup = { ...params(side), entryFiles: [] };
  const { sidecar } = await viteFixtureWorker(context, setup.sourceRoot);
  const result = await sidecar.call<ViteCssResult>("transformViteCss", {
    setup,
    stylesheet,
    file: path.join(setup.sourceRoot, stylesheet),
  });
  await sidecar.call("shutdown");
  return result;
}

for (const side of sides)
  test(`Tailwind on the ${side} imports the source of a workspace stylesheet`, async (context) => {
    const fixture = await workspace(context, probe);
    await fixture.write(side, "vite.config.mjs", tailwind);
    await fixture.write(
      side,
      stylesheet,
      '@import "local/theme.css";\n.site { @apply underline; }\n@import "tailwindcss" source(none);',
    );
    const { text, dependencies } = await transform(context, fixture, side);
    assert.match(text, new RegExp(`\\.source-${side} `, "u"));
    assert.match(text, /text-decoration-line: underline/u);
    assert.ok(Object.hasOwn(dependencies, `${pkg}/src/theme.css`));
  });

test("a plugin keeps Vite's choice outside the roots, for a missing path, and without an importer", async (context) => {
  const fixture = await workspace(context, probe);
  const { head } = fixture.roots;
  for (const [file, name] of [
    ["../outside.css", "outside"],
    ["src/fallback.css", "fallback"],
    ["site/root.css", "root"],
    ["root.css", "directory"],
  ] as const)
    await fixture.write("head", file, `.${name} { color: teal }`);
  await fixture.write(
    "head",
    "vite.config.mjs",
    `import path from "node:path";
     import tailwindcss from "@tailwindcss/vite";
     let resolve;
     export default {
       root: "site",
       resolve: { alias: {
         "@outside": path.resolve(import.meta.dirname, "../outside"),
         "./fallback.css": path.resolve(import.meta.dirname, "missing"),
       } },
       plugins: [tailwindcss(), {
         name: "without-importer",
         enforce: "pre",
         configResolved(config) {
           resolve = config.createResolver({
             extensions: [".css"], mainFields: ["style"], tryIndex: false, preferRelative: true,
           });
         },
         async transform(code, id) {
           if (id.includes("site.css"))
             return code + ".file { --file: '" + (await resolve("./root.css")) + "' }";
         },
       }],
     };`,
  );
  await fixture.write(
    "head",
    stylesheet,
    '@import "@outside";\n@import "./fallback.css";\n@import "tailwindcss" source(none);',
  );
  const { text, dependencies } = await transform(context, fixture, "head");
  assert.match(text, /\.outside /u);
  assert.match(text, /\.fallback /u);
  assert.ok(text.includes(path.join(head, "site/root.css")), text);
  assert.deepEqual(
    Object.keys(dependencies).filter((name) => name.includes("outside")),
    [],
  );
});

for (const side of sides)
  test(`Tailwind on the ${side} reads the stylesheet, the plugin, and the config of a package`, async (context) => {
    const fixture = await workspace(context, probe);
    await fixture.write(
      side,
      "vite.config.mjs",
      tailwind.replace(
        "{ plugins",
        '{ resolve: { alias: { "~tools": "tools" } }, plugins',
      ),
    );
    for (const [file, text] of [
      ["package.json", '{"name":"tools","type":"module"}'],
      ["theme.css", ".aliased { color: teal }"],
      ["plugin.js", utility("installed")],
      [
        "config.js",
        'export default { prefix: "", theme: { colors: { ink: "#123456" } } };',
      ],
    ] as const)
      await fixture.write("head", `node_modules/tools/${file}`, text);
    for (const own of sides) {
      await fixture.write(own, `${pkg}/plugin.js`, utility(`own-${own}`));
      await fixture.write(
        own,
        `${pkg}/package.json`,
        '{"name":"local","type":"module","exports":{"./*":"./*"}}',
      );
    }
    await fixture.write(
      side,
      stylesheet,
      `@import "tailwindcss" source(none);
       @import "~tools/theme.css";
       @plugin "~tools/plugin.js";
       @plugin "local/plugin.js";
       @config "tools/config.js";
       @source inline("installed own-${side} text-ink");`,
    );
    const { text } = await transform(context, fixture, side);
    for (const name of ["aliased", "installed", `own-${side}`, "text-ink"])
      assert.match(text, new RegExp(`\\.${name} \\{`, "u"));
  });

test("a plugin on the base keeps each result of Vite that the installation cannot replace", async (context) => {
  const fixture = await workspace(context, probe);
  const { head } = fixture.roots;
  for (const [file, text] of [
    ["node_modules/excluded/package.json", '{"name":"excluded"}'],
    ["node_modules/excluded/index.js", "export default 1;"],
    [
      "node_modules/optional/package.json",
      '{"name":"optional","exports":{".":"./index.css"}}',
    ],
    ["node_modules/optional/index.css", ".optional { color: teal }"],
    ["../outside/package.json", '{"name":"outside"}'],
    ["../outside/index.js", "export default 1;"],
  ] as const)
    await fixture.write("head", file, text);
  await fs.symlink(
    path.join(head, "../outside"),
    path.join(head, "node_modules/outside"),
    "junction",
  );
  await fixture.write(
    "base",
    "package.json",
    '{"type":"module","browser":{"excluded":false}}',
  );
  await fixture.write(
    "base",
    "vite.config.mjs",
    `let packages, styles;
     export default {
       resolve: { alias: { "~outside": "outside", "~optional": "optional" } },
       plugins: [{
         name: "results",
         enforce: "pre",
         configResolved(config) {
           packages = config.createResolver({ mainFields: ["browser", "module"] });
           styles = config.createResolver({
             extensions: [".css"], mainFields: ["style"], tryIndex: false, preferRelative: true,
           });
         },
         async transform(code, id) {
           const results = [
             await packages("excluded", id),
             await packages("~outside", id),
             await styles("~optional/missing.css", id),
             await packages("absent", id),
           ];
           return ".results { --results: '" + results.join("|") + "' }";
         },
       }],
     };`,
  );
  await fixture.write("base", stylesheet, "");
  const { text } = await transform(context, fixture, "base");
  assert.match(
    text,
    /'__vite-browser-external\|outside\|optional\/missing\.css\|'/u,
  );
});
