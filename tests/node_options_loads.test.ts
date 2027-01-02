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

/** The files of `files` that a trial with `--import=./pre.mjs` or `options` tells, in any order. */
async function told(
  context: TestContext,
  files: Record<string, string>,
  options = "--import=./pre.mjs",
): Promise<(string | null)[]> {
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
  const { stdout } = await promisify(execFile)(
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
  assert.ok(stdout.endsWith("\nmokly: end\n"));
  const names = stdout
    .split("\n")
    .filter((line) => line.startsWith("\x1e"))
    .map((line) => JSON.parse(line.slice(1)) as string | null)
    .map((file) => file && path.relative(root, file).replaceAll(path.sep, "/"))
    .filter((file) => file === null || (file && !file.startsWith("..")));
  return [...new Set(names)].sort();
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
  const files = {
    "pre.mjs":
      'import { execFileSync } from "node:child_process"; if (!process.env.INNER) execFileSync(process.execPath, ["-e", ""], { env: { ...process.env, INNER: "1" } });',
  };
  assert.ok((await told(context, files)).includes(null));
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
