import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import type { PreloadAnswers } from "../packages/mokly/src/generated/sidecar/PreloadAnswers.js";

import { write } from "./helpers/static_changes.js";

const run = promisify(execFile);

/** Characters that `NODE_OPTIONS` or an address escapes. Node loads no ES module below a `\`. */
const special = `a b,c'd%20#é${process.platform === "win32" ? "" : '"?'}`;

/** Start `main.mjs` of a base as the core does, and read what it prints. */
async function start(
  context: TestContext,
  kind: "import" | "loader" | "require",
  name: (root: string) => string,
  files: Record<string, string>,
  links: Record<string, string> = {},
) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), `mokly-${special}-`));
  context.after(() => fs.rm(folder, { recursive: true, force: true }));
  const root = await fs.realpath(folder);
  for (const [file, text] of Object.entries({
    "work/node_modules/installed/package.json":
      '{"exports":{"import":"./i.mjs","require":"./r.cjs"}}',
    "work/node_modules/installed/i.mjs": "",
    "work/node_modules/installed/r.cjs": "",
    ...files,
  }))
    await write(root, file, text);
  for (const [link, target] of Object.entries(links))
    await fs.symlink(
      path.join(root, target),
      path.join(root, link),
      "junction",
    );
  return async (main: string) => {
    const [base, installation] = ["base", "work"].map((side) =>
      path.join(root, side),
    ) as [string, string];
    const preload = { kind, name: name(root) };
    const lookup = await run(process.execPath, [
      "--experimental-import-meta-resolve",
      path.resolve("packages/mokly/dist/sidecar/preload-lookup.js"),
      JSON.stringify({ base, installation, preloads: [preload] }),
    ]);
    const { modules, options } = JSON.parse(
      lookup.stdout.slice(0, -"mokly: end\n".length),
    ) as PreloadAnswers;
    await write(base, "main.mjs", main);
    const quoted = [
      ...options,
      `--${kind}=${modules[0]!.address ?? preload.name}`,
    ].map((option) => JSON.stringify(option));
    const { stdout } = await run(process.execPath, ["main.mjs"], {
      cwd: base,
      env: { ...process.env, NODE_OPTIONS: quoted.join(" ") },
    });
    return stdout.trim();
  };
}

const both = (files: Record<string, string>) =>
  Object.fromEntries(
    ["base", "work"].flatMap((side) =>
      Object.entries(files).map(([file, text]) => [`${side}/${file}`, text]),
    ),
  );

const tries = (code: string) =>
  `await ${code}.then(() => "found", ({ code }) => code)`;

test("only the modules of NODE_OPTIONS get the installed packages on a base", async (context) => {
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    both({
      "own.mjs": 'import "./tools/part.mjs"; import "installed";',
      "tools/part.mjs":
        'import "installed"; globalThis.late = () => import("installed");',
    }),
  );
  const child = `console.log(${tries('import("installed")')});`;
  assert.equal(
    await main(`import { Worker } from "node:worker_threads";
      import { execFileSync } from "node:child_process";
      import fs from "node:fs"; import { once } from "node:events";
      console.log(${tries("globalThis.late()")}, ${tries('import("installed")')});
      fs.mkdirSync("below"); fs.writeFileSync("below/child.mjs", ${JSON.stringify(child)});
      console.log(String(execFileSync(process.execPath, ["below/child.mjs"])).trim());
      await once(new Worker(new URL("./below/child.mjs", import.meta.url)), "exit");`),
    [
      "found ERR_MODULE_NOT_FOUND",
      ...Array(2).fill("ERR_MODULE_NOT_FOUND"),
    ].join("\n"),
  );
});

test("a process or a thread of a base that gets only NODE_OPTIONS loads the modules of the base", async (context) => {
  const main = await start(
    context,
    "require",
    () => "./own.cjs",
    both({ "own.cjs": 'require("installed"); globalThis.own = "own";' }),
  );
  const shown = JSON.stringify("console.log(globalThis.own)");
  assert.equal(
    await main(`import { Worker } from "node:worker_threads";
      import { execFileSync } from "node:child_process"; import { once } from "node:events";
      const { NODE_OPTIONS, SystemRoot } = process.env;
      const env = { NODE_OPTIONS, ...(SystemRoot && { SystemRoot }) };
      console.log(String(execFileSync(process.execPath, ["-e", ${shown}], { env })).trim());
      await once(new Worker(${shown}, { eval: true, env }), "exit");`),
    "own\nown",
  );
});

for (const [name, call] of [
  [
    "a null parent",
    'register(new URL("./loader.mjs", import.meta.url), null);',
  ],
  ["no parent", 'register(new URL("./loader.mjs", import.meta.url));'],
  ["its own address", 'register("./loader.mjs", import.meta.url);'],
  [
    "its address in the options",
    'register("./loader.mjs", { parentURL: import.meta.url });',
  ],
] as const)
  test(`a module of NODE_OPTIONS registers a loader of the base with ${name}`, async (context) => {
    const main = await start(
      context,
      "import",
      () => "./own.mjs",
      both({
        "own.mjs": `import { register } from "node:module"; ${call}`,
        "loader.mjs": `import "installed";
          export const resolve = (name, context, next) =>
            name === "asked" ? { url: "data:text/javascript,", shortCircuit: true } : next(name, context);`,
      }),
    );
    assert.equal(
      await main(`console.log(${tries('import("asked")')});`),
      "found",
    );
  });

test("a module of NODE_OPTIONS searches only the folders that it names", async (context) => {
  const main = await start(
    context,
    "require",
    () => "./own.cjs",
    both({
      "own.cjs": `const ask = (folder) => {
        try { return require.resolve("installed", { paths: [folder] }) && "found"; }
        catch ({ code }) { return code; }
      };
      globalThis.asked = [ask(require("node:os").tmpdir()), ask(__dirname)].join(" ");`,
    }),
  );
  assert.equal(
    await main("console.log(globalThis.asked);"),
    "MODULE_NOT_FOUND found",
  );
});

test("a link in an absolute name of NODE_OPTIONS gives the file of its side", async (context) => {
  const main = await start(
    context,
    "import",
    (root) => pathToFileURL(path.join(root, "work/linked/own.mjs")).href,
    both({
      "first/own.mjs": 'globalThis.own = "first";',
      "second/own.mjs": 'globalThis.own = "second";',
    }),
    { "base/linked": "base/first", "work/linked": "work/second" },
  );
  assert.equal(await main("console.log(globalThis.own);"), "first");
});

test("a hook of a base sees no condition of Mokly", async (context) => {
  const main = await start(
    context,
    "import",
    () => "./own.mjs",
    both({
      "own.mjs": `import "installed"; import { registerHooks } from "node:module";
        globalThis.seen = new Set();
        registerHooks({ resolve(name, context, next) {
          for (const condition of context.conditions) globalThis.seen.add(condition);
          return next(name, context);
        } });`,
    }),
  );
  const seen = await main(`import { createRequire } from "node:module";
    await import("./own.mjs?again"); createRequire(import.meta.url)("node:fs");
    console.log([...globalThis.seen].join());`);
  assert.match(seen, /node/);
  assert.doesNotMatch(seen, /mokly/);
});
