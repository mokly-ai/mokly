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
  await fs.symlink(
    path.join(absentPackage, ".storybook/main.ts"),
    path.join(root, "outside/main.ts"),
    "file",
  );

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
      Object.hasOwn(optional, "loaderError"),
      false,
      `${main} optional reply carries a loader error`,
    );
  }
  await sidecar.call("shutdown");
});
