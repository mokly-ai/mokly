import path from "node:path";
import type { TestContext } from "node:test";

import type { CssResult } from "../../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./sidecar.js";
import { git } from "./static_changes.js";

/**
 * Process `a{}` on a side with a plugin that gives the values of the installed package `reader`.
 * Git ignores the files of `ignored` in the working tree. `prepare` changes it before the start.
 */
export async function loadRepositoryFiles(
  context: TestContext,
  side: "head" | "base",
  reader: string,
  sources: (side: string) => Record<string, string>,
  ignored: Record<string, string> = {},
  {
    env,
    prepare,
  }: {
    env?: NodeJS.ProcessEnv;
    prepare?: (head: string) => Promise<unknown>;
  } = {},
) {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const installed = path.join(head, "node_modules");
  for (const name of ["head", "base"])
    for (const [file, source] of Object.entries({
      "postcss.mjs": `import reader from "reader";
        export default { plugins: [{ postcssPlugin: "values", async Once(root) {
          root.append({ prop: "values", value: (await reader((name) => import(name, {}))).join("_") });
        } }] };`,
      ...sources(name),
    }))
      await write(path.join(root, name, file), source);
  await write(path.join(installed, "reader/package.json"), "{}");
  await write(
    path.join(installed, "reader/index.js"),
    `const fs = require("node:fs");
    const path = require("node:path");
    const { pathToFileURL } = require("node:url");
    const root = path.resolve(__dirname, "../..");
    const code = (error) => error.code;
    module.exports = async (load) => { ${reader} };`,
  );
  await write(
    path.join(installed, "second/index.js"),
    'module.exports = require("lab-local").label;',
  );
  await link(path.join(head, "packages/local"), `${installed}/lab-local`);
  await link(path.join(head, "packages/other"), `${installed}/lab-other`);
  for (const [file, source] of Object.entries(ignored))
    await write(path.join(head, file), source);
  await write(path.join(head, ".gitignore"), "node_modules\ndist\ngenerated\n");
  await git(head, "init", "-q");
  await prepare?.(head);
  const sidecar = startSidecar(context, undefined, { ...process.env, ...env });
  await sidecar.call("hello");
  const { text, readEvidence } = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      context: side,
      sourceRoot: path.join(root, side),
      repositoryRoots: [head],
      postcss: "postcss.mjs",
      moduleResolution: {
        ...bundleParams().moduleResolution,
        dependencyRoot: head,
        packageRoots: [head],
      },
      text: "a{}",
    }),
  );
  await sidecar.call("shutdown");
  const reads = readEvidence.reads.map(({ path: file }) =>
    path.relative(head, file),
  );
  return {
    values: /values:\s*([\w.-]+)/.exec(text)?.[1]?.split("_"),
    reads,
  };
}
