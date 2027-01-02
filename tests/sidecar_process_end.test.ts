import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { nativeRoot, write } from "./helpers/native_resolution.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";

const openPort = `
  import { MessageChannel } from "node:worker_threads";
  const { port1, port2 } = new MessageChannel();
  port1.on("message", () => {});
  globalThis.ports = [port1, port2];
`;

/** Evaluate `code` of a consumer in a sidecar, and send `shutdown`. */
async function shutDown(
  context: TestContext,
  root: string,
  code: string,
  hello = {},
) {
  await write(
    path.join(root, "home.mockup.tsx"),
    `${code}
    import { definePage } from "@mokly/mokly";
    export default definePage({ path: "home", title: "Home", description: "", render: () => "<p>Home</p>" });`,
  );
  const sidecar = startSidecar(context);
  let [stdout, stderr] = ["", ""];
  sidecar.child.stdout.on("data", (chunk) => (stdout += String(chunk)));
  sidecar.child.stderr.on("data", (chunk) => (stderr += String(chunk)));
  await sidecar.call("hello", hello);
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      storiesFiles: [],
      parts: [{}],
      entryFiles: ["home.mockup.tsx"],
    }),
  );
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  const closed = once(sidecar.child, "close");
  assert.equal(await sidecar.call("shutdown"), null);
  return { closed, stdout: () => stdout, stderr: () => stderr };
}

test("a sidecar ends after shutdown while an open message port of the consumer keeps it", async (context) => {
  const root = await nativeRoot(context);
  const { closed, stderr } = await shutDown(
    context,
    root,
    `${openPort} process.stderr.write = () => true;`,
  );
  assert.deepEqual(await closed, [0, null]);
  assert.equal(stderr(), "");
});

test("a sidecar that ends itself writes no mark without a frame", async (context) => {
  const root = await nativeRoot(context);
  const { closed, stdout } = await shutDown(context, root, openPort, {
    marks: true,
  });
  assert.deepEqual(await closed, [0, null]);
  const lines = stdout().split("\n");
  assert.equal(lines.pop(), "");
  for (const line of lines)
    assert.match(line.replace("\x1e", "marked "), /^marked \{/);
});

for (const [name, port] of [
  ["no open port", ""],
  ["an open message port", openPort],
] as const)
  test(`a sidecar with ${name} finishes the work of the consumer before it ends`, async (context) => {
    const root = await nativeRoot(context);
    const go = path.join(root, "go.txt");
    const written = path.join(root, "written.txt");
    const { closed } = await shutDown(
      context,
      root,
      `${port}
      import { existsSync, writeFileSync } from "node:fs";
      const timer = setInterval(() => {
        if (!existsSync(${JSON.stringify(go)})) return;
        clearInterval(timer);
        writeFileSync(${JSON.stringify(written)}, "done");
      }, 20);`,
    );
    // Longer than an idle sidecar waits before it ends itself.
    await setTimeout(800);
    await write(go, "");
    assert.deepEqual(await closed, [0, null]);
    assert.equal(await fs.readFile(written, "utf8"), "done");
  });
