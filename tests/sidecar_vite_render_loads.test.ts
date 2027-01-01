import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { PageResult } from "../packages/mokly/src/generated/sidecar/PageResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

for (const [side, env] of [
  ["head", {}],
  ["base", {}],
  ["head", { NODE_OPTIONS: "--preserve-symlinks" }],
] as const)
  test(`a render of a Vite ${side} gives the repository files that Node loaded for it${"NODE_OPTIONS" in env ? " through a preserved link" : ""}`, async (context) => {
    const fixture = await reviewFixture(context, side, "vite", {
      ...process.env,
      ...env,
    });
    const [head] = fixture.params.repositoryRoots;
    assert.ok(head);
    await fs.rm(path.join(head, "node_modules"), { recursive: true });
    for (const name of ["vite", "react", "react-dom"])
      await link(
        path.resolve("node_modules", name),
        path.join(head, "node_modules", name),
      );
    fixture.params.moduleResolution.packageRoots.unshift(head);
    const installed = (file: string, text: string) =>
      write(path.join(head, "node_modules", file), text);
    for (const name of ["late", "early", "lone", "looked", "tried", "scoped"]) {
      for (const root of new Set([head, fixture.root])) {
        const file = (name: string, text: string) =>
          write(path.join(root, "packages", name), text);
        await file(`${name}/package.json`, JSON.stringify({ name }));
        await file(`${name}/index.js`, source(name));
      }
      await link(
        path.join(head, "packages", name),
        path.join(head, "node_modules", name),
      );
    }
    const hosts = {
      text: "exports.text = (name) => require(name);",
      load: `let loaded = false;
        exports.load = (name) => (import(name).then(() => (loaded = true)), loaded);`,
      scoped: `const { createRequire } = require("node:module");
        exports.scoped = (from, name) => createRequire(from)(name);`,
      attempt: `exports.attempt = (name) => {
          try { return require(name); } catch (error) { return error.message; }
        };`,
      look: `let path;
        exports.look = (name) => path ? require(name) : (path = require.resolve(name), "path");`,
    };
    for (const [name, text] of Object.entries(hosts))
      await installed(`host-${name}/index.js`, text);
    const pages = {
      first: ["text", `text("early")`],
      second: ["text", `text(["la", "te"].join(""))`],
      loading: ["load", `load("lone")`],
      looking: ["look", `look("looked")`],
      trying: ["attempt", `attempt("tried")`],
      scoping: [
        "scoped",
        `scoped(new URL("../tools/none.js", import.meta.url), "scoped")`,
      ],
    } as const;
    const files = Object.keys(pages).map((name) => `src/${name}.mockup.ts`);
    fixture.params.entryFiles = files;
    for (const [name, [host, expression]] of Object.entries(pages))
      await fixture.write(
        `src/${name}.mockup.ts`,
        reviewPage(
          `String(${expression})`,
          `import { ${host} } from "host-${host}";`,
        ),
      );
    const bundle = await fixture.compile();
    const texts: Record<string, string> = {};
    let twice = false;
    /** The body of a page, and the packages of its record. */
    const render = async (name: keyof typeof pages) => {
      const { html, repositoryLoads = {} }: PageResult = await fixture.render(
        bundle,
        `src/${name}.mockup.ts`,
      );
      const packages = new Set(
        Object.keys(repositoryLoads).map((file) => file.split("/")[1]!),
      );
      const expected = [...packages].flatMap((name) => [
        [`packages/${name}/index.js`, texts[name] ?? source(name)],
        [`packages/${name}/package.json`, JSON.stringify({ name })],
      ]);
      assert.deepEqual(
        repositoryLoads,
        Object.fromEntries(
          expected.map(([file, text]) => [
            file,
            file!.startsWith("packages/tried/") && twice ? "" : sha256(text!),
          ]),
        ),
      );
      return [/<body>(.*)<\/body>/.exec(html)?.[1], ...[...packages].sort()];
    };

    assert.deepEqual(await render("first"), ["early", "early"]);
    // The digest is of the bytes that Node loaded, and not of a later edit.
    await write(path.join(fixture.root, "packages/early/index.js"), "edited");
    assert.deepEqual(await render("second"), ["late", "early", "late"]);
    assert.deepEqual(await render("first"), ["early", "early", "late"]);

    while ((await render("loading"))[0] !== "true");
    assert.deepEqual(await render("loading"), ["true", "lone"]);

    // A lookup alone loads nothing, so an edit before the load counts.
    assert.equal((await render("looking"))[0], "path");
    texts.looked = 'module.exports = "edited";';
    await write(
      path.join(fixture.root, "packages/looked/index.js"),
      texts.looked,
    );
    assert.deepEqual(await render("looking"), ["edited", "looked"]);

    // Node loads a module again after a failure, so no digest proves the bytes.
    const tried = path.join(fixture.root, "packages/tried/index.js");
    texts.tried = 'throw new Error("broken");';
    await write(tried, texts.tried);
    assert.deepEqual(await render("trying"), ["broken", "tried"]);
    twice = true;
    await write(tried, source("tried"));
    assert.deepEqual(await render("trying"), ["tried", "tried"]);

    // Nothing tells which module loads from the path of another file.
    assert.deepEqual(await render("scoping"), ["scoped", "scoped"]);
    assert.deepEqual(await render("loading"), ["true", "lone", "scoped"]);
    await fixture.sidecar.call("shutdown");
  });

function source(name: string): string {
  return `module.exports = "${name}";`;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

test("a render can find a FIFO, and a file that it then removes, with `require.resolve`", async (context) => {
  const fixture = await reviewFixture(context);
  if (process.platform !== "win32")
    execFileSync("mkfifo", [path.join(fixture.root, "pipe")]);
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "text()",
      `import fs from "node:fs";
import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
const text = () => {
  if (process.platform !== "win32") resolve("../pipe");
  const file = new URL("../removed.json", import.meta.url);
  fs.writeFileSync(file, "{}");
  resolve("../removed.json");
  fs.rmSync(file);
  return fs.readFileSync(resolve("../data.json"), "utf8");
};`,
    ),
  );
  await fixture.write("data.json", "1");
  const { html, repositoryLoads } = await fixture.render(
    await fixture.compile(),
  );
  assert.match(html, /<body>1<\/body>/);
  // The manifest decides the format of a file that Node loads.
  assert.deepEqual(Object.keys(repositoryLoads ?? {}).sort(), [
    "data.json",
    "package.json",
  ]);
  await fixture.sidecar.call("shutdown");
});
