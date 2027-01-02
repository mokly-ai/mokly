import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";

import type { PreloadAnswers } from "../../packages/mokly/src/generated/sidecar/PreloadAnswers.js";

import { write } from "./static_changes.js";

const run = promisify(execFile);

/** Characters that `NODE_OPTIONS` or an address escapes. Node loads no ES module below a `\`. */
const special = `a b,c'd%20#é${process.platform === "win32" ? "" : '"?'}`;

/** Start `main.mjs` of a base as the core does, and read what it prints. */
export async function start(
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
  for (const [link, target] of Object.entries(links)) {
    await fs.mkdir(path.dirname(path.join(root, link)), { recursive: true });
    await fs.symlink(
      path.join(root, target),
      path.join(root, link),
      "junction",
    );
  }
  return async (main: string) => {
    const [base, installation] = ["base", "work"].map((side) =>
      path.join(root, side),
    ) as [string, string];
    const preload = { kind, name: name(root) };
    const lookup = await run(process.execPath, [
      "--experimental-import-meta-resolve",
      path.resolve("packages/mokly/dist/sidecar/preload-lookup.js"),
      JSON.stringify({ base, installation, preloads: [preload], loaded: [] }),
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

export const both = (files: Record<string, string>) =>
  Object.fromEntries(
    ["base", "work"].flatMap((side) =>
      Object.entries(files).map(([file, text]) => [`${side}/${file}`, text]),
    ),
  );

/** The hook of a loader that answers these names. */
export const answers = (...names: string[]) =>
  `export const resolve = (name, context, next) => ${JSON.stringify(names)}.includes(name)
    ? { url: "data:text/javascript,", shortCircuit: true } : next(name, context);`;

export const tries = (code: string) =>
  `await ${code}.then(() => "found", ({ code }) => code)`;
