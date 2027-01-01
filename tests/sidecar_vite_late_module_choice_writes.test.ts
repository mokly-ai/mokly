import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { at, chosen, entry, unexpected } from "./fixtures/vite_late_modules.js";
import { reviewPage } from "./fixtures/vite_review.js";
import { link } from "./helpers/native_resolution.js";

const manifest = "tools/package.json";
const main = JSON.stringify({ main: "late.cjs" });

for (const [name, choice, before] of [
  [
    "manifest",
    { load: 'load("./tools").color', files: { [manifest]: main } },
    `fs.writeFileSync(${at(manifest)}, '${main}' + " ".repeat(Date.now() % 9)),`,
  ],
  [
    "manifest beside a loaded module",
    {
      load: 'load("./tools").color',
      files: {
        [manifest]: '{ "main": "prime.cjs" }',
        "tools/prime.cjs": 'exports.color = "gray";',
      },
    },
    `load("./tools/prime.cjs"), fs.writeFileSync(${at(manifest)}, '${main}'),`,
  ],
  [
    "link behind another link",
    {
      load: 'load("./current/late.cjs").color',
      links: { middle: "tools", current: "middle" },
    },
    `fs.unlinkSync(${at("middle")}), fs.symlinkSync(${at("tools")}, ${at("middle")}, "junction"),`,
  ],
] as const)
  for (const expectedWrites of [undefined, unexpected])
    test(`a ${name} that a plugin writes before it selects a late file is no input ${expectedWrites ? "in Serve" : "in a build"}`, async (context) => {
      const { bundle, render, shutdown } = await chosen(
        context,
        choice,
        before,
      );
      const built = await bundle(expectedWrites);
      assert.match((await render(built)).html!, /navy/u);
      const { metadataInputs } = built.compiled;
      for (const input of [manifest, "current/late.cjs", "middle/late.cjs"])
        assert.ok(!(input in metadataInputs), input);
      await shutdown();
    });

test("another target of a link that selects a late file needs a fresh worker", async (context) => {
  const { bundle, root, write, shutdown } = await chosen(context, {
    load: 'load("./current/late.cjs").color',
    files: { "other/late.cjs": 'exports.color = "maroon";' },
    links: { current: "tools" },
  });
  await bundle(unexpected);
  await fs.unlink(path.join(root, "current"));
  await link(path.join(root, "other"), path.join(root, "current"));
  await write("src/added.ts", "");
  await assert.rejects(bundle(unexpected), { code: "fresh-worker-required" });
  await shutdown();
});

for (const [name, load, files] of [
  [
    "a plugin makes, loads through and removes",
    `((link) => {
      fs.symlinkSync(${at("tools")}, link, "junction");
      const { color } = load(link + "/late.cjs");
      fs.unlinkSync(link);
      return color;
    })(${at("link-")} + process.hrtime.bigint())`,
  ],
  [
    "the loaded module removes",
    `((link) => {
      fs.symlinkSync(${at("tools")}, link, "junction");
      globalThis.link = link;
      return load(link + "/once.cjs").color;
    })(${at("link-")} + process.hrtime.bigint())`,
    {
      "tools/once.cjs": `delete require.cache[__filename];
        require("node:fs").unlinkSync(globalThis.link);
        exports.color = "navy";`,
    },
  ],
  [
    "a plugin puts in the place of another one for its load",
    `((link) => {
      fs.renameSync(link, link + "-saved");
      fs.symlinkSync(${at("tools")}, link, "junction");
      const { color } = load(link + "/late.cjs");
      fs.unlinkSync(link);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      fs.renameSync(link + "-saved", link);
      return color;
    })(${at("link-current")})`,
    { "other/late.cjs": 'exports.color = "maroon";' },
  ],
] as const)
  test(`a link that ${name} is no input in Serve`, async (context) => {
    const { bundle, render, write, shutdown } = await chosen(context, {
      load,
      files,
      links: { "link-current": "other" },
    });
    for (const text of ["", "// again"]) {
      await write(entry, reviewPage("__COLOR__", text));
      const built = await bundle(unexpected);
      assert.match((await render(built)).html!, /navy/u);
      const { metadataInputs } = built.compiled;
      assert.ok(
        !Object.keys(metadataInputs).some((file) => /^link-/u.test(file)),
      );
    }
    await shutdown();
  });

for (const [prime, color] of [
  ["prime.js", undefined],
  ["prime.cjs", "maroon"],
] as const)
  test(`another main field beside the loaded ${prime} ${color ? "keeps the worker, which reads it now" : "needs a fresh worker, because Node keeps the manifest"}`, async (context) => {
    const { bundle, digest, render, write, shutdown } = await chosen(context, {
      load: `load(code.includes("folder") ? "./tools" : "./tools/${prime}").color`,
      files: {
        [manifest]: main,
        "tools/other.cjs": 'exports.color = "maroon";',
        [`tools/${prime}`]: 'exports.color = "gray";',
      },
    });
    assert.match((await render(await bundle(unexpected))).html!, /gray/u);
    await write(manifest, JSON.stringify({ main: "other.cjs" }));
    await write(entry, reviewPage("__COLOR__", "// folder"));
    if (color) {
      const built = await bundle(unexpected);
      assert.match((await render(built)).html!, new RegExp(color, "u"));
      const { metadataInputs } = built.compiled;
      assert.equal(metadataInputs[manifest], await digest(manifest));
    } else
      await assert.rejects(bundle(unexpected), {
        code: "fresh-worker-required",
      });
    await shutdown();
  });
