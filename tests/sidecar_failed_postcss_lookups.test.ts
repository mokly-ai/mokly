import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { fileState } from "../packages/mokly/src/sidecar/file-states.js";

import { failure, project } from "./helpers/failed_lookups.js";

for (const [name, module, repairs] of [
  [
    "a file that a plugin rejects",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      if (fs.readFileSync(rules + "present.txt", "utf8") !== "good")
        throw new Error("rejected");
    }}]};`,
    ["rules/present.txt"],
  ],
  [
    "a file that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      try {
        fs.readFileSync(rules + "gone.txt");
      } catch (cause) {
        throw new Error("no rules", { cause });
      }
    }}]};`,
    ["rules/gone.txt"],
  ],
  [
    "a file that a plugin misses below the working directory",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      fs.readFileSync("rules/gone.txt");
    }}]};`,
    ["rules/gone.txt"],
  ],
  [
    "a computed module that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      createRequire(import.meta.url)("../rules/" + ["gone"].join() + ".json");
    }}]};`,
    ["rules/gone.json"],
  ],
  [
    "a computed folder without an index",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      createRequire(import.meta.url)(["../rules/folder"].join());
    }}]};`,
    ["rules/folder/index.js", "rules/folder/package.json"],
  ],
  [
    "the missing main file of a computed folder",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      createRequire(import.meta.url)(["../rules/main"].join());
    }}]};`,
    ["rules/main/dist/main.js", "rules/main/package.json"],
  ],
  [
    "a computed import that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", async Once() {
      await import(["../rules/gone.mjs"].join());
    }}]};`,
    ["rules/gone.mjs"],
  ],
  [
    "the files that a plugin reported before its failure",
    `export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
      result.messages.push({type: "dependency", file: rules + "gone.txt"});
      result.messages.push({type: "dir-dependency", dir: rules + "new"});
      throw new Error("rejected");
    }}]};`,
    ["rules/gone.txt", "rules/new"],
  ],
  [
    "a module that the configuration misses",
    'import "../plugins/gone.mjs"; export default {plugins: []};',
    ["plugins/gone.mjs", "plugins/gone.mts"],
  ],
  [
    "a module that the configuration cannot run",
    'import "../plugins/broken.mjs"; export default {plugins: []};',
    ["plugins/broken.mjs"],
  ],
  [
    "a plugin that is not installed",
    "export default {plugins: {fresh: {}}};",
    ["node_modules/fresh/package.json", "node_modules/fresh/index.js"],
  ],
] as const)
  test(`a failed PostCSS request names ${name}`, async (context) => {
    const { root, css } = await project(context, {
      "app/view.css": "a{}",
      "rules/present.txt": "bad",
      "rules/folder/other.txt": "",
      "rules/main/package.json": '{"main":"dist/main.js"}',
      "plugins/broken.mjs": 'throw new Error("broken");',
      "config/postcss.mjs": `import fs from "node:fs";
        import { createRequire } from "node:module";
        const rules = import.meta.dirname + "/../rules/";
        ${module}`,
    });
    const { lookups } = await failure(css());
    for (const file of ["config/postcss.mjs", ...repairs])
      assert.equal(
        lookups[file],
        fileState(path.join(root, file)) ?? null,
        file,
      );
  });

test("a failed PostCSS request names no reported file of a package", async (context) => {
  const { css } = await project(context, {
    "app/view.css": "a{}",
    "node_modules/example/data.json": "{}",
    "config/postcss.mjs": `const file =
        import.meta.dirname + "/../node_modules/example/data.json";
      export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
        result.messages.push({type: "dependency", file});
        throw new Error("rejected");
      }}]};`,
  });
  const { lookups } = await failure(css());
  assert.ok("config/postcss.mjs" in lookups);
  assert.ok(!("node_modules/example/data.json" in lookups));
});

test("a failed PostCSS request gives no state to a file that changed after its read", async (context) => {
  const { root, css } = await project(context, {
    "app/view.css": "a{}",
    "rules/deleted.txt": "bad",
    "rules/saved.txt": "bad",
    "rules/written.txt": "bad",
    "config/postcss.mjs": `import fs from "node:fs";
      const rules = import.meta.dirname + "/../rules/";
      export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
        for (const name of ["saved", "written"])
          result.messages.push({type: "dependency", file: rules + name + ".txt"});
        fs.readFileSync(rules + "deleted.txt");
        fs.rmSync(rules + "deleted.txt");
        fs.readFileSync(rules + "saved.txt");
        fs.writeFileSync(rules + "saved.txt", "good");
        fs.readFileSync(rules + "written.txt");
        fs.writeFileSync(rules + "written.txt", "good");
        fs.readFileSync(rules + "written.txt");
        throw new Error("rejected");
      }}]};`,
  });
  const { lookups } = await failure(css());
  assert.equal(lookups["rules/deleted.txt"], "gone");
  assert.equal(lookups["rules/saved.txt"], null);
  const written = "rules/written.txt";
  assert.equal(lookups[written], fileState(path.join(root, written)));
});

test("a failed PostCSS request keeps a change after the read of a part or through a link", async (context) => {
  const { root, css } = await project(context, {
    "app/view.css": "a{}",
    "data/linked.txt": "bad",
    "data/kept.txt": "bad",
    "rules/part.txt": "bad",
    "rules/same.txt": "bad",
    "config/postcss.mjs": `import fs from "node:fs";
      const at = (file) => import.meta.dirname + "/../" + file;
      const first = (file) => {
        const handle = fs.openSync(at(file));
        fs.readSync(handle, Buffer.alloc(1), 0, 1, 0);
        fs.closeSync(handle);
      };
      export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
        for (const name of ["linked", "kept"]) {
          const file = at("rules/" + name + ".txt");
          fs.symlinkSync(at("data/" + name + ".txt"), file);
          result.messages.push({type: "dependency", file});
          fs.readFileSync(file);
        }
        fs.writeFileSync(at("data/linked.txt"), "good");
        for (const name of ["part", "same"]) first("rules/" + name + ".txt");
        fs.writeFileSync(at("rules/part.txt"), "good");
        throw new Error("rejected");
      }}]};`,
  });
  const { lookups } = await failure(css());
  for (const name of ["linked", "part"])
    assert.equal(lookups[`rules/${name}.txt`], null, name);
  for (const name of ["kept", "same"]) {
    const file = `rules/${name}.txt`;
    assert.equal(lookups[file], fileState(path.join(root, file)), name);
  }
});

/** Unix follows a link before a `..` behind it, and Windows removes the `..` first. */
test(
  "a failed PostCSS request names the file that a path behind a link opens",
  {
    skip: process.platform === "win32",
  },
  async (context) => {
    const { root, css } = await project(context, {
      "app/view.css": "a{}",
      "data/nested/keep.txt": "",
      "data/rules/value.txt": "bad",
      "data/rules/buffer.txt": "bad",
      "rules/plain.txt": "bad",
      "config/postcss.mjs": `import fs from "node:fs";
      const root = import.meta.dirname + "/../";
      fs.symlinkSync("data/nested", root + "via");
      fs.symlinkSync("rules", root + "linked");
      export default {plugins: [{postcssPlugin: "rules", Once() {
        fs.readFileSync(root + "via/../rules/value.txt");
        fs.readFileSync(Buffer.from(root + "via/../rules/buffer.txt"));
        fs.readFileSync(root + "linked/plain.txt");
        throw new Error("rejected");
      }}]};`,
    });
    const { lookups } = await failure(css());
    for (const file of [
      "data/rules/value.txt",
      "data/rules/buffer.txt",
      "linked/plain.txt",
    ])
      assert.equal(lookups[file], fileState(path.join(root, file)), file);
    for (const file of ["rules/value.txt", "rules/buffer.txt"])
      assert.ok(!(file in lookups), file);
  },
);

test("a failed PostCSS request gives each reported folder with its pattern once", async (context) => {
  const { root, css } = await project(context, {
    "app/view.css": "a{}",
    "config/postcss.mjs": `const rules = import.meta.dirname + "/../rules";
      const report = (dir, glob) => ({
        type: "dir-dependency", plugin: "rules", dir, ...(glob && { glob }),
      });
      export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
        result.messages.push(
          report(rules, "*.txt"), report(rules, "*.txt"), report(rules),
          report("../rules/new"), report(rules, 1), report(""),
          { type: "dependency", file: rules + "/one.txt" },
        );
        throw new Error("rejected");
      }}]};`,
  });
  const folder = { kind: "directory", plugin: "rules" };
  assert.deepEqual((await failure(css())).folders, [
    { ...folder, path: path.join(root, "rules"), glob: "*.txt" },
    { ...folder, path: path.join(root, "rules") },
    { ...folder, path: "../rules/new" },
  ]);
});

test("an invalid report keeps the folders of the other reports", async (context) => {
  const { root, css } = await project(context, {
    "app/view.css": "a{}",
    "config/postcss.mjs": `const dir = import.meta.dirname + "/../rules";
      export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
        result.messages.push({ type: "dir-dependency", dir }, { type: "dependency" });
      }}]};`,
  });
  assert.deepEqual((await failure(css())).folders, [
    { kind: "directory", path: path.join(root, "rules") },
  ]);
});
