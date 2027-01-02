import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { baseFile } from "../packages/mokly/dist/sidecar/preload-addresses.js";
import type { PreloadAnswers } from "../packages/mokly/src/generated/sidecar/PreloadAnswers.js";

import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

/** A module that Node loads first, and that the pages can see. */
const preload = (name: string) =>
  `globalThis.preloads = [...(globalThis.preloads ?? []), "${name}"];`;

/** A page that shows the preloads whose name starts with `prefix`. */
const page = (side: string, prefix: string) => `// ${side}
import { definePage } from "@mokly/mokly";
export const page = definePage({ title: "Home", description: "", render: () =>
  "<!doctype html><html><head><title>Home</title></head><body>" +
  globalThis.preloads.filter((name) => name.startsWith("${prefix}")).join() +
  "</body></html>" });`;

test("Changes compares a project whose NODE_OPTIONS names packages and repository files", async (context) => {
  const files = (side: string) => ({
    "src/installed.mockup.ts": page(side, "installed"),
    "src/local.mockup.ts": page(side, "local"),
    "src/same.mockup.ts": page("both sides", "local"),
    "src/still.mockup.ts": page("both sides", "installed"),
    "local.mjs": preload(`local ${side}`),
    "resolve.mjs": `import { spawn } from "node:child_process";
      import fs from "node:fs";
      import { registerHooks } from "node:module";
      const url = new URL("local.mjs", import.meta.url).href;
      registerHooks({ resolve: (name, context, next) =>
        name === "hooks" ? { url, shortCircuit: true } : next(name, context) });
      // A module can also write text, at any time and without an end of the line, and start a
      // process that keeps the output open.
      fs.writeSync(1, "start of the module");
      const write = process.stdout.write.bind(process.stdout);
      setInterval(() => write("text of the module\\n"), 5).unref();
      process.on("exit", () => fs.writeSync(1, "end of the module\\n"));
      if (process.argv[1]?.includes("sidecar"))
        spawn(process.execPath, ["-e", "require('net').connect(process.env.ALIVE)"], {
          env: { ...process.env, NODE_OPTIONS: "" },
          stdio: ["ignore", "inherit", "ignore"],
        }).unref();`,
    "packages/hooks/package.json": '{"name":"@fixture/hooks","main":"i.cjs"}',
    "packages/hooks/i.cjs": preload(`local package ${side}`),
  });
  const root = await consumer(context, {
    "mokly.config.json": '{"roots":[{"dir":"src"}],"review":{"base":"base"}}',
    ".gitignore": "node_modules\n.context/\n",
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
  const packages = await fs.realpath(path.join(root, "node_modules"));
  await fs.rm(path.join(root, "node_modules"));
  for (const [file, text] of Object.entries({
    ...files("head"),
    "node_modules/hooks/package.json":
      '{"exports":{".":{"import":"./i.mjs","require":"./r.cjs"},"./loader":"./loader.mjs"}}',
    "node_modules/hooks/i.mjs": preload("installed import"),
    "node_modules/hooks/r.cjs": preload("installed require"),
    "node_modules/hooks/loader.mjs":
      "export const resolve = (name, context, next) => next(name, context);",
  }))
    await write(root, file, text);
  for (const [name, target] of [
    ["@mokly", path.join(packages, "@mokly")],
    ["@fixture/hooks", path.join(root, "packages/hooks")],
  ] as const) {
    const link = path.join(root, "node_modules", name);
    await fs.mkdir(path.dirname(link), { recursive: true });
    await fs.symlink(target, link, "junction");
  }
  const alive = net.createServer().listen(0, "127.0.0.1");
  await once(alive, "listening");
  let started = 0;
  alive.on("connection", (socket) => {
    started += 1;
    socket.on("error", () => {});
  });
  const ALIVE = String((alive.address() as net.AddressInfo).port);
  for (const [NODE_OPTIONS, same] of [
    [
      '--import=hooks -r "hooks" --loader hooks/loader --import ./local.mjs --require=@fixture/hooks',
      // Only the modules of `NODE_OPTIONS` tell the two renders of these pages apart.
      [
        ["same", "changed"],
        ["still", "unmodified"],
      ],
    ],
    // Here the project answers the name itself, and not with its installed package.
    ["--import ./resolve.mjs --import=hooks", []],
  ] as const) {
    const { index, stderr } = await build(
      root,
      ["--sidecars=1"],
      "rich",
      undefined,
      { NODE_OPTIONS, ALIVE },
    );
    assert.equal(index.changesStatus, "ready", stderr);
    assert.deepEqual(
      index.pages
        .slice(0, same.length + 2)
        .map(({ path, changes }) => [
          path,
          changes?.status === "ready" && changes.kind,
        ]),
      [["installed", "unmodified"], ["local", "changed"], ...same],
    );
  }
  assert.ok(started > 0);
  // The server closes when each process that a module started has stopped.
  alive.close();
  await once(alive, "close");
});

test("an address of a folder does not count as a module of the base", async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-preloads-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [file, text] of [
    ["base/node_modules/hooks/package.json", '{"exports":"./dist"}'],
    ["base/node_modules/hooks/dist/i.mjs", ""],
    ["work/node_modules/hooks/package.json", '{"exports":"./i.mjs"}'],
    ["work/node_modules/hooks/i.mjs", ""],
  ] as const)
    await write(root, file, text);
  const real = await fs.realpath(root);
  const { stdout } = await promisify(execFile)(process.execPath, [
    "--experimental-import-meta-resolve",
    path.resolve("packages/mokly/dist/sidecar/preload-lookup.js"),
    JSON.stringify({
      base: path.join(real, "base"),
      installation: path.join(real, "work"),
      preloads: [{ kind: "import", name: "hooks" }],
      loaded: [],
    }),
  ]);
  const tool = path.join(real, "work/node_modules/hooks/i.mjs");
  const { href } = pathToFileURL(tool);
  assert.ok(stdout.endsWith("mokly: end\n"));
  const { modules } = JSON.parse(
    stdout.slice(0, -"mokly: end\n".length),
  ) as PreloadAnswers;
  assert.deepEqual(modules, [
    { address: href, absent: false, file: null, tool },
  ]);
});

test("a base loads its own copy of a repository file and the installed file of a package", () => {
  for (const [paths, root, base] of [
    [path.posix, "/repo", "/cache/data"],
    [path.win32, "C:\\repo", "D:\\cache\\data"],
  ] as const) {
    const at = (...names: string[]) => paths.join(root, ...names);
    for (const [file, expected] of [
      [at("packages", "hooks.mjs"), paths.join(base, "packages", "hooks.mjs")],
      [at("..hooks.mjs"), paths.join(base, "..hooks.mjs")],
      [at("node_modules", "a", "i.js"), at("node_modules", "a", "i.js")],
      [at("..", "repo-hooks.mjs"), at("..", "repo-hooks.mjs")],
    ] as const)
      assert.equal(baseFile(root, base, file, paths), expected);
  }
});
