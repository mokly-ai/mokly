import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { write } from "./helpers/static_changes.js";

const program = (name: string) =>
  path.resolve("packages/mokly/dist/sidecar", name);

/** The folder of a trial with `--import=./pre.mjs` or `options`, and what it writes. */
async function trial(
  context: TestContext,
  files: Record<string, string>,
  options = "--import=./pre.mjs",
): Promise<{ root: string; output: string; records: (string | null)[] }> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-loads-"));
  context.after(() => fs.rm(folder, { recursive: true, force: true }));
  const root = await fs.realpath(folder);
  for (const [file, text] of Object.entries(files))
    await write(root, file, text);
  const record = [`--require=${program("preload-record.cjs")}`];
  if (options.includes("--loader"))
    record.push(
      `--loader=${pathToFileURL(program("preload-record-loader.js")).href}`,
    );
  const quoted = record.map((option) => JSON.stringify(option)).join(" ");
  const { stdout: output } = await promisify(execFile)(
    process.execPath,
    [program("preload-trial.js")],
    {
      cwd: root,
      env: {
        ...process.env,
        MOKLY_PRELOAD_RECORDS: root,
        NODE_OPTIONS: `${quoted} ${options}`,
      },
    },
  );
  const names = output
    .split("\n")
    .filter((line) => line.startsWith("\x1e"))
    .map((line) => JSON.parse(line.slice(1)) as [string, string | null] | null)
    .map(
      (record) =>
        record && path.relative(root, record[0]).replaceAll(path.sep, "/"),
    )
    .filter((file) => file === null || (file && !file.startsWith("..")));
  return { root, output, records: [...new Set(names)].sort() };
}

/** The files of `files` that a complete trial tells, in any order. */
async function told(
  ...args: Parameters<typeof trial>
): Promise<(string | null)[]> {
  const { output, records } = await trial(...args);
  assert.ok(output.endsWith("\nmokly: end\n"));
  return records;
}

const value = { "value.mjs": 'export default "value";' };

test("a trial tells each file that the modules of NODE_OPTIONS load", async (context) => {
  const hooks = `import { registerHooks } from "node:module";
    const url = new URL("value.mjs", import.meta.url).href;
    registerHooks({ resolve: (name, context, next) =>
      name === "alias" ? { url, shortCircuit: true } : next(name, context) });`;
  for (const [name, code, loaded, files] of [
    ["a static import", 'import "./value.mjs";', "value.mjs", value],
    [
      "a computed import",
      'await import(["./value", "mjs"].join("."));',
      "value.mjs",
      value,
    ],
    [
      "an import that the start does not wait for",
      'setTimeout(() => import("./value.mjs"), 5);',
      "value.mjs",
      value,
    ],
    [
      "an import that a hook of the project answers",
      `${hooks} await import("alias");`,
      "value.mjs",
      value,
    ],
    [
      "a JSON file that a CommonJS module requires",
      'import "./list.cjs";',
      "list.cjs value.json",
      { "list.cjs": 'require("./value.json");', "value.json": "{}" },
    ],
    [
      "a file that code reads",
      'import { readFile } from "node:fs/promises"; import { readFileSync } from "node:fs"; readFileSync("a.txt"); await readFile("b.txt");',
      "a.txt b.txt",
      { "a.txt": "", "b.txt": "" },
    ],
    [
      "a file that a CommonJS module looks up and that Node reads as an environment",
      'import { createRequire } from "node:module"; createRequire(import.meta.url).resolve("./value.json"); process.loadEnvFile("own.env");',
      "own.env value.json",
      { "value.json": "{}", "own.env": "A=1" },
    ],
    [
      "a module of a package, but not a program that it finds",
      'import "tool";',
      "node_modules/tool/index.js",
      {
        "node_modules/tool/index.js": 'require.resolve("./bin/program");',
        "node_modules/tool/bin/program": "",
      },
    ],
    [
      "a file of a thread",
      'import { Worker, isMainThread } from "node:worker_threads"; import { once } from "node:events"; if (isMainThread) await once(new Worker("./thread.mjs"), "exit");',
      "thread.mjs value.mjs",
      { ...value, "thread.mjs": 'import "./value.mjs";' },
    ],
    [
      "a file of a thread with an environment of its own",
      'import { Worker, isMainThread } from "node:worker_threads"; import { once } from "node:events"; if (isMainThread) await once(new Worker("./thread.mjs", { env: { NODE_OPTIONS: process.env.NODE_OPTIONS } }), "exit");',
      "thread.mjs value.mjs",
      { ...value, "thread.mjs": 'import "./value.mjs";' },
    ],
    [
      "a file of a thread that does not keep the process alive",
      'import { Worker, isMainThread } from "node:worker_threads"; if (isMainThread) new Worker("./thread.mjs").unref();',
      "thread.mjs value.mjs",
      { ...value, "thread.mjs": 'import "./value.mjs";' },
    ],
    [
      "the imports of a registered loader",
      'import { register } from "node:module"; register("./loader.mjs", import.meta.url);',
      "loader.mjs value.mjs",
      { ...value, "loader.mjs": 'import "./value.mjs";' },
    ],
  ] as const)
    await context.test(name, async (context) => {
      const expected = ["pre.mjs", ...loaded.split(" ")].sort();
      const files_ = { "pre.mjs": code, ...files };
      assert.deepEqual(await told(context, files_), expected);
    });
});

test("a trial tells the imports of a --loader", async (context) => {
  const files = { "loader.mjs": 'import "./value.mjs";', ...value };
  assert.deepEqual(await told(context, files, "--loader ./loader.mjs"), [
    "loader.mjs",
    "value.mjs",
  ]);
});

test("a trial does not know the files of another Node process", async (context) => {
  for (const [name, command, unknown] of [
    ["Node", 'execFileSync(process.execPath, ["-e", ""], options)', true],
    ["Node in a shell", "execSync('node -e \"\"', options)", true],
    ["a script", 'execFileSync("npm", ["--version"], options)', true],
    ["another program", 'execFileSync("hostname", [], options)', false],
    ...(process.platform === "win32"
      ? []
      : ([
          [
            "a link of a version manager",
            'symlinkSync("/bin/ls", "node"); execFileSync("./node", [], options)',
            true,
          ],
        ] as const)),
  ] as const) {
    const files = {
      "pre.mjs": `import { execFileSync, execSync } from "node:child_process"; import { symlinkSync } from "node:fs";
        const options = { env: { ...process.env, INNER: "1" }, shell: process.platform === "win32" };
        if (!process.env.INNER) ${command};`,
    };
    const unknowns = (await told(context, files)).includes(null);
    assert.equal(unknowns, unknown, name);
  }
});

test("a trial removes the lock that a module creates", async (context) => {
  const { root, output, records } = await trial(context, {
    "pre.mjs": `import fs from "node:fs"; import { writeFile } from "node:fs/promises";
      fs.openSync("sync.lock", "wx"); await writeFile("async.lock", "", { flag: "wx" });
      await new Promise((done) => fs.writeFile("callback.lock", "", { flag: "wx" }, done));
      try { fs.openSync("own.lock", "wx"); } catch { await import("./value.mjs"); }`,
    "own.lock": "",
    ...value,
  });
  assert.ok(output.endsWith("\nmokly: end\n"));
  assert.deepEqual(records, ["pre.mjs", "value.mjs"]);
  const files = ["own.lock", "pre.mjs", "value.mjs"];
  assert.deepEqual((await fs.readdir(root)).sort(), files);
});

test("a trial tells no bytes of a file outside the repository", async (context) => {
  const other = path.resolve("packages/mokly/package.json");
  const { output } = await trial(context, {
    "pre.mjs": `import fs from "node:fs"; fs.readFileSync(${JSON.stringify(other)});`,
  });
  const line = JSON.stringify([other, null]);
  assert.ok(output.includes(`\x1e${line}\n`), output);
});
