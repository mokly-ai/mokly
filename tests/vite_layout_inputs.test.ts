import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { LayoutFileFact } from "../packages/mokly/src/sidecar/layout-facts.js";
import { layoutDigest } from "../packages/mokly/src/sidecar/layout-facts.js";
import type { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { settleLayouts } from "../packages/mokly/src/sidecar/vite-layout-inputs.js";
import type { LayoutRequest } from "../packages/mokly/src/sidecar/vite-layout-inputs.js";

const name = "tsconfig.json";

function layoutFile(context: TestContext): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mokly-layout-"));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return path.join(root, name);
}

/** The inputs of a request whose lookups gave `facts` about the layout file. */
function request(file: string, facts: LayoutFileFact[]): LayoutRequest {
  return {
    paths: { metadataName: path.basename } as unknown as ModulePaths,
    layouts: new Map([[file, facts]]),
    modules: new Map(),
    inputs: {},
    metadataInputs: {},
  };
}

test("each graph keeps the state that its own lookup of a layout file read", (context) => {
  const file = layoutFile(context);
  fs.writeFileSync(file, "first");
  const read = layoutDigest(file)!;
  fs.writeFileSync(file, "last");
  const end = layoutDigest(file)!;
  const graph = (digest: string) =>
    request(file, [{ kind: "content", file, digest }]);
  for (const graphs of [
    [graph(read), graph(end)],
    [graph(end), graph(read)],
  ]) {
    const reads = graphs.map(({ layouts }) => ({
      digest: (layouts.get(file)![0] as { digest: string }).digest,
    }));
    const requests = new Set(
      graphs.filter((_, index) => reads[index]!.digest === read),
    );
    assert.deepEqual(settleLayouts(graphs), [
      { requests, file, name, read, end },
    ]);
    assert.deepEqual(
      graphs.map(({ metadataInputs }) => ({ digest: metadataInputs[name] })),
      reads,
    );
  }
});

test("a layout file that is gone after its lookup reports a digest that no file has", (context) => {
  const file = layoutFile(context);
  const lookup = request(file, [{ kind: "presence", file, present: true }]);
  const [changed] = settleLayouts([lookup]);
  assert.equal(changed?.end, null);
  assert.notEqual(changed?.read, null);
  assert.equal(lookup.metadataInputs[name], changed?.read);
});

test(
  "a layout file that cannot be read at the end of the request is no input",
  { skip: process.platform === "win32" || process.getuid?.() === 0 },
  (context) => {
    const file = layoutFile(context);
    fs.writeFileSync(file, "layout");
    const digest = layoutDigest(file);
    fs.chmodSync(file, 0);
    const lookup = request(file, [{ kind: "content", file, digest }]);
    assert.deepEqual(settleLayouts([lookup]), []);
    assert.deepEqual(lookup.metadataInputs, {});
  },
);
