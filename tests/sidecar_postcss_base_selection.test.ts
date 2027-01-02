import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { write } from "./helpers/native_resolution.js";
import { loadRepositoryFiles as load } from "./helpers/postcss_base.js";
import { git } from "./helpers/static_changes.js";

const attempt = `const attempt = async (run) => {
  try { return await run(); } catch (error) { return code(error).replaceAll("_", "-"); }
};`;

test("a PostCSS base selects a workspace file with the manifest of its own side", async (context) => {
  const { values } = await load(
    context,
    "base",
    `${attempt}
    return [
      require("lab-local"),
      (await import("lab-local")).default,
      require(require.resolve("lab-local")),
      require("lab-local/old"),
      (await import("lab-local/old")).default,
      await attempt(() => require("lab-local/new")),
      require("lab-other"),
      (await import("lab-other")).default,
    ];`,
    (side) => {
      const own = side === "base" ? "old" : "new";
      return {
        "packages/local/package.json": JSON.stringify({
          name: "lab-local",
          exports: { ".": `./${own}.cjs`, [`./${own}`]: `./${own}.cjs` },
        }),
        "packages/local/old.cjs": 'module.exports = "old";',
        "packages/local/new.cjs": 'module.exports = "new";',
        "packages/other/package.json": JSON.stringify({
          name: "lab-other",
          main: `dist/${own}.js`,
        }),
        "packages/other/src/old.js": 'module.exports = "source";',
        "packages/other/src/new.js": 'module.exports = "other";',
      };
    },
    { "packages/other/dist/new.js": 'module.exports = "build";' },
  );
  assert.deepEqual(values, [
    ...Array<string>(5).fill("old"),
    "ERR-PACKAGE-PATH-NOT-EXPORTED",
    "source",
    "source",
  ]);
});

test("an installed package loads a path that only the PostCSS base has", async (context) => {
  const { values } = await load(
    context,
    "base",
    `return [
      require("../../old.cjs"),
      (await import("../../old.cjs")).default,
      require(require.resolve("../../old.cjs")),
      require(path.join(root, "old.cjs")),
    ];`,
    (side): Record<string, string> =>
      side === "base" ? { "old.cjs": 'module.exports = "base";' } : {},
  );
  assert.deepEqual(values, Array(4).fill("base"));
});

test("`require.resolve` gives the file that a PostCSS base loads", async (context) => {
  for (const [side, expected] of [
    ["equal", "build"],
    [undefined, "source"],
  ]) {
    const { values } = await load(
      context,
      "base",
      `return [
        require("lab-local"),
        require(require.resolve("lab-local")),
        require(require.resolve("lab-local", { paths: [process.cwd()] })),
      ];`,
      (own) => ({
        "packages/local/package.json":
          '{ "name": "lab-local", "main": "dist/index.js" }',
        "packages/local/src/index.js": `// ${side ?? own}
          module.exports = "source";`,
      }),
      { "packages/local/dist/index.js": 'module.exports = "build";' },
    );
    assert.deepEqual(values, Array(3).fill(expected));
  }
});

test("a PostCSS base takes no file from the working tree that a commit can have", async (context) => {
  const { values, reads } = await load(
    context,
    "base",
    `${attempt}
    return [
      require("lab-local"),
      await attempt(() => require("../../nested/tracked.cjs")),
      require("../../checkout/own.cjs"),
      require("../../themes/generated/theme.cjs"),
    ];`,
    (side) => ({
      "packages/local/package.json":
        '{ "name": "lab-local", "main": "dist/index.js" }',
      "themes/.gitignore": "other",
      ...(side === "head" && {
        "packages/local/added.cjs": "",
        "nested/tracked.cjs": "",
      }),
    }),
    {
      "packages/local/dist/index.js": `try { require("../added.cjs"); } catch (error) {
        module.exports = error.code.replaceAll("_", "-");
      }`,
      "themes/generated/theme.cjs": 'module.exports = "theme";',
    },
    {
      async prepare(head) {
        await git(head, "add", ".");
        const checkout = path.join(head, "checkout");
        await write(path.join(checkout, "own.cjs"), 'module.exports = "own";');
        for (const folder of [checkout, path.join(head, "nested")]) {
          await git(folder, "init", "-q");
          await git(folder, "config", "user.name", "Mokly Test");
          await git(folder, "config", "user.email", "test@example.com");
          await git(folder, "add", ".");
          await git(folder, "commit", "-qm", "nested");
        }
      },
    },
  );
  assert.deepEqual(values, [
    "MODULE-NOT-FOUND",
    "MODULE-NOT-FOUND",
    "own",
    "theme",
  ]);
  for (const file of [".gitignore", "themes/.gitignore"])
    assert.ok(reads.includes(file), file);
});

test("a PostCSS base refuses a build that can hold the code of a changed package", async (context) => {
  const { values } = await load(
    context,
    "base",
    'return [require("lab-local")];',
    (side) => ({
      "packages/local/package.json":
        '{ "name": "lab-local", "main": "dist/index.js", "devDependencies": { "lab-other": "*" } }',
      "packages/local/src/index.js": 'module.exports = require("lab-other");',
      "packages/other/package.json": '{ "name": "lab-other" }',
      "packages/other/index.js": `module.exports = "${side}";`,
    }),
    { "packages/local/dist/index.js": 'module.exports = "head";' },
  );
  assert.deepEqual(values, ["base"]);
});

test("a PostCSS base keeps the query and the fragment of a file URL", async (context) => {
  const { values } = await load(
    context,
    "base",
    `const url = pathToFileURL(process.cwd() + "/generated/theme.mjs").href;
    return [(await import(url + "?a#b")).default];`,
    () => ({}),
    {
      "generated/theme.mjs": `const { search, hash } = new URL(import.meta.url);
        export default (search + hash).replace("?", "").replace("#", "");`,
    },
  );
  assert.deepEqual(values, ["ab"]);
});

const transform = `const sources = {
  "outer.js": 'module.exports = require("./index.js");',
  "index.js": 'module.exports = "transformed";',
};
export const load = async (url, context, next) => {
  const source = url.includes("/second/") && sources[url.split("/").at(-1)];
  return source ? { format: "commonjs", source, shortCircuit: true } : next(url, context);
};`;
const loader = `data:text/javascript,${encodeURIComponent(transform)}`;
const register = `require("node:module").register(${JSON.stringify(loader)});`;
const preload = `import { register } from "node:module"; register(${JSON.stringify(loader)});`;

for (const side of ["head", "base"] as const)
  test(`an asynchronous loader of the project works on the PostCSS ${side}`, async (context) => {
    for (const option of [
      `--loader=${loader}`,
      `--import=data:text/javascript,${encodeURIComponent(preload)}`,
      undefined,
    ]) {
      const { values } = await load(
        context,
        side,
        `${option ? "" : register}
        return [(await import("../second/outer.js")).default, require("../../own.cjs")];`,
        (name) => ({ "own.cjs": `module.exports = "${name}";` }),
        { "node_modules/second/outer.js": "" },
        option === undefined ? {} : { env: { NODE_OPTIONS: option } },
      );
      assert.deepEqual(values, ["transformed", side]);
    }
  });
