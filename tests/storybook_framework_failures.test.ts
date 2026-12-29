import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  appSetup,
  file,
  frameworkProject,
  main,
} from "./fixtures/storybook_framework.js";
import { failure } from "./helpers/failed_lookups.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { startSidecar } from "./helpers/sidecar.js";
import { write } from "./helpers/static_changes.js";

const data = "data/framework.txt";
const good = 'export default { framework: "fixture-framework" };';
/** A `main.*` that fails while its data file has no text. */
const failing = (end: string) => `import fs from "node:fs";
  const framework = fs.readFileSync(new URL("../../../${data}", import.meta.url), "utf8");
  if (!framework) ${end};
  export default { framework };`;
const ends = ['throw new Error("no framework")', "process.exit(1)"];

for (const vite of [false, true]) {
  const adapter = vite ? "Vite" : "esbuild";
  test(`${adapter} Serve repairs a bundle through a file that only a failed framework lookup read`, async (context) => {
    const { root, folder } = await frameworkProject(context, vite);
    await write(
      root,
      "mokly.config.json",
      JSON.stringify({
        ...(vite && { compiler: { name: "vite", config: appSetup } }),
        roots: [{ dir: path.posix.dirname(file) }],
        storybook: { config: folder },
      }),
    );
    await write(root, main, good);
    const running = await serve(context, root, process.env, [], true);
    try {
      const url = await running.ready();
      const { index } = await completed(url, running.signal, "story");
      await write(root, data, "");
      await write(root, main, failing(ends[0]!));
      await running.wait("stderr", /main\.ts: Storybook/);
      await write(root, data, "fixture-framework");
      await completed(url, running.signal, "story", fetch, {
        afterRevision: index.revision,
      });
    } finally {
      await running.close();
    }
  });

  test(`A failed framework lookup of ${adapter} names each file that it read or did not find`, async (context) => {
    const { root, params, folder } = await frameworkProject(context, vite);
    const fails = async (reason: RegExp) => {
      const sidecar = startSidecar(context, root);
      await sidecar.call("hello");
      const { message, lookups } = await failure(
        sidecar.call("bundle", params),
      );
      assert.match(message, reason);
      for (const name of [main, data])
        assert.equal(typeof lookups[name], "string", name);
      assert.equal(lookups[`${folder}/main.js`], null);
      await sidecar.call("shutdown");
    };
    await write(root, data, "");
    for (const end of ends) {
      await write(root, main, failing(end));
      await fails(/main\.ts: Storybook/);
    }
    await write(root, data, "no-such-framework");
    await fails(/@storybook\/react/);
  });

  test(`A failed framework lookup of ${adapter} names no file that a process can still write`, async (context) => {
    const { root, params, folder } = await frameworkProject(context, vite);
    const child = `(await import("node:child_process")).spawn(process.execPath,
      ["-e", "setTimeout(() => {}, 20_000)"],
      { cwd: ${JSON.stringify(os.tmpdir())}, detached: true, stdio: "ignore" }).unref();`;
    for (const [text, end] of [
      ["", ends[0]!],
      ["", ends[1]!],
      ["no-such-framework", ends[0]!],
    ] as const) {
      await write(root, data, text);
      await write(root, main, `${child}\n${failing(end)}`);
      const sidecar = startSidecar(context, root);
      await sidecar.call("hello");
      const { lookups } = await failure(sidecar.call("bundle", params));
      assert.equal(typeof lookups[main], "string", text);
      assert.equal(lookups[`${folder}/main.js`], null);
      assert.ok(!(data in lookups), text);
      await sidecar.call("shutdown");
    }
  });
}
