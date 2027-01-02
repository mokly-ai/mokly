import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { consumer, serve } from "./helpers/mokly_serve.js";
import { git, screen, write } from "./helpers/static_changes.js";

async function folder(context: TestContext): Promise<string> {
  const made = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-store-"));
  context.after(() => fs.rm(made, { recursive: true, force: true }));
  return fs.realpath(made);
}

/** A project with a page that shows `globalThis.value()`, and a screen that the store always keeps. */
async function project(context: TestContext, files: Record<string, string>) {
  const root = await consumer(context, {
    "mokly.config.json": '{"roots":[{"dir":"src"}],"review":{"base":"HEAD"}}',
    ".gitignore": "node_modules\n",
    "src/plain.screen.html": screen("plain"),
    "src/home.mockup.ts": `import { definePage } from "@mokly/mokly";
      export const page = definePage({ title: "Home", description: "", render: () =>
        "<!doctype html><html><head><title>Home</title></head><body>" + globalThis.value() + "</body></html>" });`,
    ...files,
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
  ])
    await git(root, ...args);
  return root;
}

/** The page of a Serve that starts now and ends after its render store wrote the documents. */
async function shown(
  context: TestContext,
  root: string,
  cache: string,
  options: string,
): Promise<string> {
  const env = {
    ...process.env,
    NODE_OPTIONS: options,
    XDG_CACHE_HOME: cache,
    LOCALAPPDATA: cache,
    HOME: cache,
  };
  const running = await serve(context, root, env, ["--debug-timings"]);
  const { signal } = running;
  const url = await running.ready();
  const read = async (name: string) => {
    const file = `${url}/static/mokly-generated/${name}`;
    const response = await fetch(file, { signal });
    assert.equal(response.status, 200);
    return response.text();
  };
  const text = await read("home/index.html");
  await read("plain/index.mobile.html");
  await running.wait(
    "stderr",
    /^\[mokly:timing\] (?=.*"stage":"render\.store")(?=.*"queued":0,"active":0)(?=.*"(?:hits|writes)":[1-9])/mu,
  );
  await running.close();
  return text;
}

test("a Serve that starts again shows a new version of a tool in NODE_OPTIONS", async (context) => {
  const [cache, home] = [await folder(context), await folder(context)];
  const install = async (version: string) => {
    const manifest = JSON.stringify({ name: "tool", version });
    await write(home, "package.json", manifest);
    const code = `globalThis.value = () => "version ${version}";`;
    await write(home, "index.cjs", code);
  };
  const root = await project(context, {});
  const tool = path.join(home, "index.cjs").replaceAll("\\", "/");
  const options = `--require=${JSON.stringify(tool)}`;
  for (const version of ["1.0.0", "2.0.0"]) {
    await install(version);
    assert.ok((await shown(context, root, cache, options)).includes(version));
  }
});

test("a Serve that starts again shows an edit of a file that a page loads through NODE_OPTIONS", async (context) => {
  const root = await project(context, {
    "pre.cjs": 'globalThis.value = () => require("./value.cjs");',
  });
  const cache = await folder(context);
  for (const value of ["before", "after"]) {
    await write(root, "value.cjs", `module.exports = "${value}";`);
    const text = await shown(context, root, cache, "--require=./pre.cjs");
    assert.ok(text.includes(value));
  }
});
