import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { lookupWinners } from "../packages/mokly/src/sidecar/lookup-winners.js";
import type { OpenLookup } from "../packages/mokly/src/sidecar/lookup-winners.js";
import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";

import { lookupFixture, repeatedRequest } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";
import { bundleParams } from "./helpers/sidecar.js";

const page = "src/review.mockup.ts";
const site = "src/site.css";
const directory = "src/shared";

const modules = {
  mainFields: ["module", "main"],
  resolveExtensions: [".mjs", ".js", ".ts", ".json"],
};
const styles = { mainFields: ["style"], resolveExtensions: [".css"] };

for (const [kind, lookup, winners, others] of [
  [
    "a module path",
    { base: "value", lookup: modules },
    ["value", "value.mjs", "value.json"],
    ["value.1.js", "value.css", "value.js.map", "index.js", "VALUE.MJS"],
  ],
  [
    "a path with a JavaScript extension",
    { base: "value.js", lookup: modules },
    ["value.js", "value.ts", "value.tsx"],
    ["value.mjs", "value.2.txt", "value"],
  ],
  [
    "a stylesheet path that starts with an underscore",
    { base: "_value", lookup: styles },
    ["_value", "_value.css"],
    ["value.css", "_value.js"],
  ],
  [
    "a Sass path",
    { base: "value", lookup: { ...styles, prefix: "_" } },
    ["_value.css", "value.css"],
    ["__value.css"],
  ],
  [
    "a folder",
    { base: ".", lookup: modules },
    ["package.json", "index.js", "index.ts"],
    ["index.log", "package.log", "index.1.js", "value.js"],
  ],
  [
    "a package",
    { folder: ".", name: "pkg" },
    ["package.json", "index.mjs", "index.css"],
    ["index.log", "readme.md"],
  ],
  [
    "a file of a package",
    { folder: ".", name: "pkg/theme" },
    ["package.json", "theme", "theme.css", "_theme.scss"],
    ["theme.log", "index.js"],
  ],
  [
    "a manual mock of a package",
    { directory: ".", stem: "installed" },
    ["installed.js", "installed.ts", "installed"],
    ["installed.test.js", "other.js"],
  ],
] as const)
  test(`a new file wins a lookup of ${kind} only at a place that the lookup tries`, async (context) => {
    const root = await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), "mokly-winners-")),
    );
    context.after(() => fs.rm(root, { recursive: true, force: true }));
    const shared = path.join(root, directory);
    await fs.mkdir(shared, { recursive: true });
    const files = [...winners, ...others];
    for (const file of files) await fs.writeFile(path.join(shared, file), "{}");
    const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
    const opened = Object.fromEntries(
      Object.entries(lookup).map(([key, value]) => [
        key,
        ["base", "folder", "directory"].includes(key)
          ? path.join(shared, value)
          : value,
      ]),
    );
    paths.lookups.opened(opened as unknown as OpenLookup);
    const found = async (folder: string, added: readonly string[]) => {
      const changed = new Map([[folder, { files, added }]]);
      const names = (await lookupWinners([paths], changed)).get(folder);
      return [...(names?.keys() ?? [])].sort();
    };
    assert.deepEqual(await found(shared, files), [...winners].sort());
    assert.deepEqual(await found(root, files), []);
    assert.deepEqual(await found(shared, others), []);
  });

/** A plugin that runs `write` after each lookup in the directory. */
const writer = (write: string) => `import fs from "node:fs";
  const directory = new URL("./${directory}/", import.meta.url);
  const add = (name, text = "") => fs.writeFileSync(new URL(name, directory), text);
  const remove = (name) => fs.rmSync(new URL(name, directory), { force: true });
  let count = 0;
  const write = () => { count += 1; ${write} };
  export default {
    css: { postcss: { plugins: [{ postcssPlugin: "writer", OnceExit: write }] } },
    plugins: [{ name: "writer", enforce: "post", transform(_code, id) {
      if (id.includes("/${directory}/value.")) write();
    } }],
  };`;

const noise =
  'for (const name of ["log", "value", "index"]) add(`${name}.${count}.txt`);';
const noisy = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    ["log", "value", "index"].map((name) => `${name}.${index + 1}.txt`),
  ).flat();

test("a winner stays out of the later list of a bundle that always writes", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    writer(
      `${noise} if (count === 2) add("value.mjs", 'export default "new";');`,
    ),
  );
  await fixture.write(`${directory}/value.js`, 'export default "old";');
  await fixture.write(
    page,
    reviewPage("value", 'import value from "./shared/value";'),
  );
  for (const [text, names] of [
    [/old/u, []],
    [/old/u, noisy(2)],
    [/new/u, [...noisy(3), "value.mjs"]],
  ] as const) {
    const bundle = await fixture.repeatedBundle();
    assert.match((await fixture.render(bundle)).html, text);
    assert.deepEqual(
      bundle.compiled.metadataDirectories[directory],
      [...names, "value.js"].sort(),
    );
  }
  await fixture.sidecar.call("shutdown");
});

test("a winner is an absent input of a stylesheet that always writes", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  const winner = `${directory}/_theme`;
  await fixture.write(
    "vite.config.ts",
    writer(`${noise} if (count === 3) add("_theme", ".new { color: navy }");`),
  );
  await fixture.write(`${directory}/_theme.css`, ".old { color: teal }");
  await fixture.write(site, '@import "./shared/_theme";');
  const transform = repeatedRequest((expected) =>
    fixture.transform(site, expected),
  );
  for (const [text, absent] of [
    [/old/u, false],
    [/old/u, false],
    [/old/u, true],
    [/new/u, false],
  ] as const) {
    const result = await transform();
    assert.match(result.text, text);
    assert.equal(result.metadataInputs?.[winner] === null, absent);
  }
  await fixture.sidecar.call("shutdown");
});

test("a plugin that always writes a winner starts one rebuild for each name", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    writer(`const names = ["value.json", "value.ts"];
      if (count % 2) names.reverse();
      remove(names[0]);
      add(names[1], "{}");`),
  );
  await fixture.write(`${directory}/value.js`, 'export default "value";');
  await fixture.write(
    page,
    reviewPage("value", 'import value from "./shared/value";'),
  );
  // Serve starts no other bundle after the third one, which lists the last names.
  for (const added of [[], [], ["value.json"]]) {
    const bundle = await fixture.repeatedBundle();
    assert.deepEqual(
      bundle.compiled.metadataDirectories[directory],
      [...added, "value.js"].sort(),
    );
  }
  await fixture.sidecar.call("shutdown");
});

test("a winner of one import does not hide the winner of another import", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    writer(`if (!fs.existsSync(new URL("one", directory))) add("one", ".new-one { color: navy }");
      else if (!fs.existsSync(new URL("two", directory))) add("two", ".new-two { color: navy }");`),
  );
  await fixture.write(`${directory}/one.css`, ".old-one { color: teal }");
  await fixture.write(`${directory}/two.css`, ".old-two { color: teal }");
  await fixture.write(site, '@import "./shared/one"; @import "./shared/two";');
  const transform = repeatedRequest((expected) =>
    fixture.transform(site, expected),
  );
  for (const [text, names] of [
    [/old-one[^]*old-two/u, ["one.css", "two.css"]],
    [/new-one[^]*old-two/u, ["one", "one.css", "two.css"]],
    // Each import now names its file exactly, so no new file can win.
    [/new-one[^]*new-two/u, undefined],
  ] as const) {
    const result = await transform();
    assert.match(result.text, text);
    assert.deepEqual(result.metadataDirectories?.[directory], names);
    await fixture.replaceWorker();
  }
  await fixture.sidecar.call("shutdown");
});

test("a file wins the import of a folder whose manifest names another folder", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  await fixture.write(
    "vite.config.ts",
    writer(
      `add(\`log-\${count}.txt\`); if (count === 2) add("value.mjs", 'export default "new";');`,
    ),
  );
  await fixture.write("src/package.json", '{"main":"./shared/value"}');
  await fixture.write(`${directory}/value.js`, 'export default "old";');
  await fixture.write(`${directory}/other.js`, 'export default "!";');
  await fixture.write(
    page,
    reviewPage(
      "value + other",
      'import value from "../src"; import other from "./shared/other";',
    ),
  );
  for (const [text, lists] of [
    [/old!/u, false],
    [/old!/u, false],
    [/new!/u, true],
  ] as const) {
    const bundle = await fixture.repeatedBundle();
    assert.match((await fixture.render(bundle)).html, text);
    const names = bundle.compiled.metadataDirectories[directory];
    assert.equal(names?.includes("value.mjs"), lists);
  }
  await fixture.sidecar.call("shutdown");
});

test("a changed directory can have the name of an object member", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  const directories = ["__proto__", "constructor"];
  await fixture.write(
    "vite.config.ts",
    `import fs from "node:fs";
    let count = 0;
    export default { plugins: [{ name: "writer", load(id) {
      const directory = /(\\/(?:__proto__|constructor)\\/)value\\.js$/u.exec(id)?.[1];
      if (directory)
        fs.writeFileSync(new URL(\`.\${directory}log-\${count++}.txt\`, import.meta.url), "log");
    } }] };`,
  );
  for (const name of directories)
    await fixture.write(`${name}/value.js`, 'export default "value";');
  await fixture.write(
    page,
    reviewPage(
      "first + second",
      directories
        .map(
          (name, index) =>
            `import ${["first", "second"][index]} from "../${name}/value";`,
        )
        .join("\n"),
    ),
  );
  const listed = async () => {
    const { compiled } = await fixture.repeatedBundle();
    const lists = new Map(Object.entries(compiled.metadataDirectories));
    return directories.map((name) => lists.get(name)?.length);
  };
  assert.deepEqual(await listed(), [1, 1]);
  assert.deepEqual(await listed(), [3, 3]);
  await fixture.sidecar.call("shutdown");
});
