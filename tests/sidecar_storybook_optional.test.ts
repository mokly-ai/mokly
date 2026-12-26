import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { ReadStorybookReply } from "../packages/mokly/src/generated/sidecar/ReadStorybookReply.js";

import { consumer } from "./helpers/mokly_serve.js";
import { nativeRoot } from "./helpers/native_resolution.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";
import { write } from "./helpers/static_changes.js";

test("Optional Storybook reads give empty entries for unusable configuration", async (context) => {
  const root = await consumer(context, {
    "failed/main.ts": 'throw new Error("main could not load");',
    "invalid/main.ts": "export default {};",
    "directory/main.js/note.txt": "Storybook selects this directory.",
    "directory/main.ts": 'export default { stories: ["../specs"] };',
    "outside-entry/main.ts": 'export default { stories: ["../specs"] };',
    "unreadable-entry/main.js/package.json": "{}",
  });
  const absentPackage = await nativeRoot(context);
  await write(
    absentPackage,
    ".storybook/main.ts",
    'export default { stories: ["../specs"] };',
  );
  const unreadable = "unreadable/main.js";
  await fs.mkdir(path.join(root, "unreadable"));
  await fs.symlink("main.js", path.join(root, unreadable), "file");
  await fs.mkdir(path.join(root, "outside"));
  const outside = await nativeRoot(context);
  await write(outside, "main.ts", 'export default { stories: ["../specs"] };');
  await fs.symlink(
    path.join(outside, "main.ts"),
    path.join(root, "outside/main.ts"),
    "file",
  );
  await write(
    outside,
    "entry/index.js",
    'module.exports = { stories: ["../specs"] };',
  );
  await write(
    root,
    "outside-entry/main.js/package.json",
    JSON.stringify({
      main: path.relative(
        path.join(await fs.realpath(root), "outside-entry/main.js"),
        path.join(await fs.realpath(outside), "entry/index.js"),
      ),
    }),
  );
  const unreadableEntry = "unreadable-entry/main.js/index.js";
  await fs.symlink("index.js", path.join(root, unreadableEntry), "file");

  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const moduleResolution = bundleParams().moduleResolution;
  for (const [sourceRoot, folder, main, diagnostic, unreadableInputs] of [
    [root, "missing", "missing/main.*", /no main file found/, undefined],
    [
      absentPackage,
      ".storybook",
      ".storybook/main.ts",
      /Cannot find module 'storybook\/package\.json'/,
      undefined,
    ],
    [root, "invalid", "invalid/main.ts", /expected a stories array/, undefined],
    [root, "unreadable", unreadable, /unreadable[/\\]main\.js/, [unreadable]],
    [
      root,
      "directory",
      "directory/main.js",
      /^directory\/main\.js: Storybook 10\.6\.2 .*directory/i,
      undefined,
    ],
    [
      root,
      "outside",
      "outside/main.ts",
      /^outside\/main\.ts: .*source is outside sourceRoot/,
      undefined,
    ],
    [
      root,
      "outside-entry",
      "outside-entry/main.js",
      /^outside-entry\/main\.js: .*source is outside sourceRoot/,
      undefined,
    ],
    [
      root,
      "unreadable-entry",
      "unreadable-entry/main.js",
      /unreadable-entry[/\\]main\.js[/\\]index\.js/,
      [unreadableEntry],
    ],
    [root, "failed", "failed/main.ts", /main could not load/, undefined],
  ] as const) {
    const params = {
      sourceRoot,
      configurationDirectory: ".",
      folder,
      repositoryRoots: [],
      moduleResolution:
        sourceRoot === absentPackage
          ? { ...moduleResolution, packageRoots: [] }
          : moduleResolution,
    };
    const required = await sidecar.call<ReadStorybookReply>(
      "readStorybook",
      params,
    );
    assert.ok("mainError" in required, JSON.stringify(required));
    assert.match(required.mainError, diagnostic, main);
    const optional = await sidecar.call<ReadStorybookReply>("readStorybook", {
      ...params,
      optional: true,
    });
    assert.ok("entries" in optional, JSON.stringify(optional));
    assert.equal(optional.main, main);
    assert.deepEqual(optional.entries, [], main);
    assert.deepEqual(optional.unreadableInputs, unreadableInputs, main);
    assert.equal(
      JSON.stringify([required, optional]).includes(path.basename(outside)),
      false,
      `${main} reply names a file outside the source root`,
    );
    assert.equal(
      Object.hasOwn(optional, "loaderError"),
      false,
      `${main} optional reply carries a loader error`,
    );
  }
  await sidecar.call("shutdown");
});

test("Storybook reads load the entry file of a selected main folder", async (context) => {
  const stories = (folder: string) =>
    `module.exports = { stories: ["../${folder}"] };`;
  const root = await consumer(context, {
    "index/main.js/index.js": stories("index-specs"),
    "manifest/main.js/package.json": '{"main":"lib/config.js"}',
    "manifest/main.js/lib/config.js": stories("manifest-specs"),
    "manifest/main.ts": "export default {};",
    "fallback/main.js/package.json": '\uFEFF{"main":"lib/config"}',
    "fallback/main.js/index.js": stories("fallback-specs"),
  });
  const loop = path.join(root, "fallback/main.js/lib/config");
  await fs.mkdir(path.dirname(loop));
  await fs.symlink("config", loop, "file");
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  for (const [folder, inputs, absent] of [
    ["index", ["index/main.js/index.js"], ["/package.json"]],
    [
      "manifest",
      [
        "manifest/main.js/lib/config.js",
        "manifest/main.js/package.json",
        "manifest/main.ts",
      ],
      [],
    ],
    [
      "fallback",
      ["fallback/main.js/index.js", "fallback/main.js/package.json"],
      ["/lib/config.js", "/lib/config.json", "/lib/config.node"],
    ],
  ] as const) {
    const reply = await sidecar.call<ReadStorybookReply>("readStorybook", {
      sourceRoot: root,
      configurationDirectory: ".",
      folder,
      repositoryRoots: [],
      moduleResolution: bundleParams().moduleResolution,
    });
    assert.ok("entries" in reply, JSON.stringify(reply));
    assert.equal(reply.main, `${folder}/main.js`);
    assert.deepEqual(
      reply.entries.map(({ files }) => files),
      [`${folder}-specs`],
    );
    assert.deepEqual(
      reply.inputs.map((input) => input.path).sort(),
      inputs,
      folder,
    );
    assert.equal(reply.unreadableInputs, undefined, folder);
    assert.deepEqual(
      reply.absentInputs.filter((file) => /main\.js[./]/.test(file)).sort(),
      [".js", ".json", ".node", ...absent].map(
        (end) => `${folder}/main.js${end}`,
      ),
      folder,
    );
  }
  await sidecar.call("shutdown");
});
