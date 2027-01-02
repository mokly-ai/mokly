import assert from "node:assert/strict";
import test from "node:test";

import { loadRepositoryFiles as load } from "./helpers/postcss_base.js";

const local = (side: string) => ({
  "packages/local/package.json":
    '{ "name": "lab-local", "exports": { "import": "./index.mjs", "require": "./index.cjs" } }',
  "packages/local/index.mjs": `export const label = "${side}";`,
  "packages/local/index.cjs": `exports.label = "${side}";`,
});

for (const side of ["head", "base"] as const)
  test(`an installed package loads the repository files of the PostCSS ${side}`, async (context) => {
    const { values } = await load(
      context,
      side,
      `return [
        require("lab-local").label,
        (await import("lab-local")).label,
        require("second"),
        require("../../tokens.cjs"),
        require(require.resolve("lab-local")).label,
        (await load(pathToFileURL(process.cwd() + "/own.mjs").href)).label,
        (await load(pathToFileURL(process.cwd() + "/own.cjs").href)).label,
      ];`,
      (name) => ({
        ...local(name),
        "tokens.cjs": `module.exports = "${name}";`,
        "own.mjs": 'export { label } from "lab-local";',
        "own.cjs": 'exports.label = require("lab-local").label;',
      }),
    );
    assert.deepEqual(values, Array(7).fill(side));
  });

test("an installed package gets the error code of Node for a file that the PostCSS base lacks", async (context) => {
  const { values } = await load(
    context,
    "base",
    `const attempt = (run) => { try { return run(); } catch (error) { return code(error); } };
    return [
      attempt(() => require("../../added.cjs")),
      await import("../../added.cjs").then(({ default: label }) => label, code),
    ].map((text) => text.replaceAll("_", "-"));`,
    (name) => ({
      ...local(name),
      ...(name === "head" && { "added.cjs": 'module.exports = "head";' }),
    }),
  );
  assert.deepEqual(values, ["MODULE-NOT-FOUND", "ERR-MODULE-NOT-FOUND"]);
});

test("a PostCSS base loads a module that an installed package writes in the working tree", async (context) => {
  const { values } = await load(
    context,
    "base",
    `const labels = [];
    for (const [name, write] of Object.entries({
      file: (file, text) => fs.writeFileSync(file, text),
      descriptor(file, text) {
        const opened = fs.openSync(file, "w");
        fs.writeSync(opened, text);
        fs.closeSync(opened);
      },
    })) {
      const file = path.join(root, "made-" + name + ".cjs");
      write(file, 'module.exports = "' + name + '";');
      labels.push(require(file));
      fs.rmSync(file);
    }
    return labels;`,
    local,
  );
  assert.deepEqual(values, ["file", "descriptor"]);
});

test("a PostCSS base takes a file that Git ignores from the working tree", async (context) => {
  const { values, reads } = await load(
    context,
    "base",
    `return [
      require("../../generated/theme.cjs"),
      require("lab-local").label,
      (await import("lab-local")).label,
    ];`,
    (side) => ({
      ...local(side),
      "packages/local/index.mjs": `import theme from "./generated/theme.cjs";
        export const label = "${side}-" + theme;`,
      "packages/local/index.cjs": `exports.label = "${side}-" + require(__dirname + "/generated/theme.cjs");`,
    }),
    {
      "generated/theme.cjs": 'module.exports = "root";',
      "packages/local/generated/theme.cjs": 'module.exports = "package";',
    },
  );
  assert.deepEqual(values, ["root", "base-package", "base-package"]);
  for (const file of [
    ".gitignore",
    "generated/theme.cjs",
    "packages/local/generated/theme.cjs",
  ])
    assert.ok(reads.includes(file), file);
});

const built = {
  "packages/local/dist/index.js":
    'exports.label = [require("./part"), require("lab-other")].join("-");',
  "packages/local/dist/part.js": 'module.exports = "build";',
};
const manifest = {
  "packages/local/package.json":
    '{ "name": "lab-local", "main": "dist/index.js", "devDependencies": { "lab-other": "*" } }',
  "packages/other/package.json": '{ "name": "lab-other" }',
};
// A Node release without type stripping loads no TypeScript source.
const [extension, type] = process.features.typescript
  ? ["ts", ": string"]
  : ["js", ""];
const label = 'return [require("lab-local").label];';

for (const [name, side, expected] of [
  ["unchanged", "equal", "build-other"],
  ["changed", undefined, "source-other"],
] as const)
  test(`a PostCSS base loads the ${name} build of a workspace package from ${side ? "the working tree" : "its source"}`, async (context) => {
    const { values, reads } = await load(
      context,
      "base",
      label,
      (own) => ({
        ...manifest,
        "packages/other/index.js": 'module.exports = "other";',
        [`packages/local/src/index.${extension}`]: `// ${side ?? own}
          import { part } from "./part.js";
          export const label = part + "-other";`,
        [`packages/local/src/part.${extension}`]: `export const part${type} = "source";`,
      }),
      built,
    );
    assert.deepEqual(values, [expected]);
    assert.ok(reads.includes(`packages/local/src/index.${extension}`));
  });

test("a PostCSS base names the changed package whose build it lacks", async (context) => {
  for (const [changed, target] of [
    ["local", "packages/local/dist/index.js"],
    ["other", "packages/other/dist/index.js"],
  ] as const)
    await assert.rejects(
      load(
        context,
        "base",
        label,
        (side) => ({
          ...manifest,
          "packages/other/package.json":
            '{ "name": "lab-other", "main": "dist/index.js" }',
          [`packages/${changed}/notes.md`]: side,
        }),
        {
          ...built,
          "packages/other/dist/index.js": 'module.exports = "other";',
        },
      ),
      {
        message: new RegExp(
          `module ${target} has no build in this side and no source that Node can load, and packages/${changed}/notes\\.md of its package lab-${changed} differs; set moduleResolution\\.sourcePackages for lab-${changed}, or give the package a source that Node can load`,
        ),
      },
    );
});
