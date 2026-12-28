import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { pathState } from "../packages/mokly/src/sidecar/file-states.js";
import type { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { PhysicalInputReader } from "../packages/mokly/src/sidecar/physical-input-reader.js";
import {
  mergedPlaces,
  missingPlaces,
  withPlaces,
} from "../packages/mokly/src/sidecar/vite-missing-places.js";

async function temporaryDirectory(context: test.TestContext) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-places-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test("a request without a failed renderer keeps no earlier place", () => {
  const earlier = new Map([["/repo/theme.ts", null]]);
  const renderers = { "renderer.tsx": { status: "ready" } } as const;
  assert.equal(missingPlaces({} as ModulePaths, renderers, earlier).size, 0);
});

test("a graph that found no file at a place wins over a graph that found one", () => {
  const found = new Map([["/repo/theme.ts", "1:2:3:4"]]);
  const missed = new Map([["/repo/theme.ts", null]]);
  for (const graphs of [
    [found, missed],
    [missed, found],
  ])
    assert.deepEqual([...mergedPlaces(graphs)], [...missed]);
});

test("a place joins the evidence only when no other input of the path contradicts it", async (context) => {
  const root = await temporaryDirectory(context);
  const file = path.join(root, "theme.ts");
  const link = path.join(root, "link");
  await fs.writeFile(file, "");
  await fs.symlink("nowhere", link);
  const state = pathState(file)!;
  const digest = "digest";
  for (const [known, place, joins] of [
    [{ kind: "absent" }, null, true],
    [{ kind: "noFile" }, null, true],
    [{ kind: "file", digest }, null, false],
    [{ kind: "filePath" }, null, false],
    [{ kind: "file", digest }, state, true],
    [{ kind: "noFile" }, state, false],
    [{ kind: "filePath" }, state, false],
  ] as const) {
    const inputs = { [file]: known };
    assert.deepEqual(
      withPlaces(inputs, new Map([[file, place]])),
      joins ? inputs : undefined,
      `${known.kind} ${place}`,
    );
  }
  for (const [at, joins] of [
    [link, true],
    [file, false],
  ] as const) {
    const inputs = { [at]: { kind: "link", target: "/elsewhere" } } as const;
    const joined = withPlaces(inputs, new Map([[at, null]]));
    assert.deepEqual(joined, joins ? inputs : undefined, at);
  }
});

test("the evidence of a place matches until a file appears there or the file changes", async (context) => {
  const root = await temporaryDirectory(context);
  const present = path.join(root, "present.ts");
  const absent = path.join(root, "absent.ts");
  await fs.writeFile(present, "one");
  const inputs = withPlaces(
    {},
    new Map([
      [present, pathState(present)],
      [absent, null],
    ]),
  )!;
  const current = () =>
    new PhysicalInputReader().markedCurrent({
      complete: false,
      durable: false,
      uncaptured: "serveEdit",
      inputs,
    });
  assert.equal(current(), true);
  await fs.writeFile(absent, "");
  assert.equal(current(), false);
  await fs.rm(absent);
  assert.equal(current(), true);
  await fs.writeFile(present, "other");
  assert.equal(current(), false);
});
