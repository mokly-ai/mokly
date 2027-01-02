import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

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
        MOKLY_PRELOAD_RECORDS: "trial",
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
  ] as const) {
    const files = {
      "pre.mjs": `import { execFileSync, execSync } from "node:child_process";
        const options = { env: { ...process.env, INNER: "1" }, shell: process.platform === "win32" };
        if (!process.env.INNER) ${command};`,
    };
    const unknowns = (await told(context, files)).includes(null);
    assert.equal(unknowns, unknown, name);
  }
});

test("a trial ends before a module creates its lock", async (context) => {
  const files = {
    "pre.mjs":
      'import { openSync, rmSync } from "node:fs"; openSync("own.lock", "wx"); rmSync("gone.txt");',
    "gone.txt": "",
  };
  const { root, output } = await trial(context, files);
  assert.ok(!output.includes("mokly: end"));
  assert.deepEqual((await fs.readdir(root)).sort(), ["gone.txt", "pre.mjs"]);
});

test("a trial does not know the files of a thread without NODE_OPTIONS", async (context) => {
  const files = {
    "pre.mjs":
      'import { Worker } from "node:worker_threads"; import { once } from "node:events"; await once(new Worker("./thread.mjs", { env: {} }), "exit");',
    "thread.mjs": 'import "./value.mjs";',
    ...value,
  };
  assert.ok((await told(context, files)).includes(null));
});

/** A page whose source is the same on both sides, and which counts its renders. */
const page = (text: string) => `import fs from "node:fs";
import { definePage } from "@mokly/mokly";
export const page = definePage({ title: "Home", description: "", render: () => {
  fs.appendFileSync(process.env.RENDERS, "x");
  return "<!doctype html><html><head><title>Home</title></head><body>" + ${text} + "</body></html>";
} });`;

test("Changes compares a page when only a file changed that a module of NODE_OPTIONS loads", async (context) => {
  for (const [name, files, text, kind, renders] of [
    [
      "an import",
      (side: string) => ({
        "pre.mjs": 'import value from "./value.mjs"; globalThis.value = value;',
        "value.mjs": `export default "${side}";`,
      }),
      "globalThis.value",
      "changed",
      2,
    ],
    [
      "a file that the module loads during a render",
      (side: string) => ({
        "pre.mjs":
          'import { createRequire } from "node:module"; const require = createRequire(import.meta.url); globalThis.value = () => require("./value.cjs");',
        "value.cjs": `module.exports = "${side}";`,
      }),
      "globalThis.value()",
      "changed",
      2,
    ],
    [
      "a file that the module loads for a page module before a render",
      (side: string) => ({
        "pre.mjs":
          'import { createRequire } from "node:module"; const require = createRequire(import.meta.url); globalThis.value = () => require("./value.cjs");',
        "value.cjs": `module.exports = "${side}";`,
        "src/home.mockup.ts": `const value = globalThis.value();\n${page("value")}`,
      }),
      "value",
      "changed",
      2,
    ],
    [
      "an edit between the processes of the head",
      () => ({
        "pre.mjs":
          'import fs from "node:fs"; import value from "./value.mjs"; globalThis.value = value; if (process.argv[1]?.endsWith("sidecar.js") && process.cwd() !== process.env.WORK) fs.writeFileSync(process.env.WORK + "/value.mjs", "export default `after`;");',
        "value.mjs": 'export default "before";',
      }),
      "globalThis.value",
      "changed",
      2,
    ],
    [
      "another Node process and no change",
      (side: string) => ({
        "pre.mjs":
          'import { execFileSync } from "node:child_process"; if (!process.env.INNER) execFileSync(process.execPath, ["-e", ""], { env: { ...process.env, INNER: "1" } }); globalThis.value = "both";',
        "other.mjs": `// ${side}`,
      }),
      "globalThis.value",
      "unmodified",
      2,
    ],
    [
      "a file that Git ignores and no change",
      (side: string) => ({
        "pre.mjs":
          'import fs from "node:fs"; import value from "./value.mjs"; try { globalThis.value = value + fs.readFileSync("ignored.txt", "utf8"); } catch { globalThis.value = "none"; }',
        "value.mjs": 'export default "both";',
        "other.mjs": `// ${side}`,
      }),
      "globalThis.value",
      "unmodified",
      1,
    ],
  ] as const)
    await context.test(name, async (context) => {
      const root = await consumer(context, {
        "mokly.config.json":
          '{"roots":[{"dir":"src"}],"review":{"base":"base"}}',
        ".gitignore": "node_modules\n.context/\nignored.txt\nrenders\n",
        "ignored.txt": "ignored",
        "src/home.mockup.ts": page(text),
        ...files("base"),
      });
      for (const args of [
        ["init", "-q"],
        ["config", "user.name", "Mokly Test"],
        ["config", "user.email", "test@example.com"],
        ["add", "."],
        ["commit", "-qm", "base"],
        ["branch", "base"],
      ])
        await git(root, ...args);
      for (const [file, text] of Object.entries(files("head")))
        await write(root, file, text);
      const log = path.join(root, "renders");
      const { index, stderr } = await build(
        root,
        ["--sidecars=1"],
        "rich",
        undefined,
        { NODE_OPTIONS: "--import=./pre.mjs", RENDERS: log, WORK: root },
      );
      assert.equal(index.changesStatus, "ready", stderr);
      const changes = index.pages[0]!.changes;
      assert.equal(changes?.status === "ready" && changes.kind, kind);
      assert.equal((await fs.readFile(log, "utf8")).length, renders);
    });
});
