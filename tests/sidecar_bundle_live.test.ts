import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleLiveResult } from "../packages/mokly/src/generated/sidecar/BundleLiveResult.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { compiledPart, liveFixture, scene } from "./helpers/live_bundle.js";
import {
  bundleParams,
  sidecarFixture,
  startSidecar,
} from "./helpers/sidecar.js";

test("the sidecar returns browser files only for requested esbuild parts", async (context) => {
  const { compile } = await liveFixture(context);
  const { parts } = await compile([3, 0, 2]);
  const compiled = compiledPart(parts[1]);
  assert.equal(compiled.part, 0);
  assert.deepEqual(Object.keys(compiled.modules), [scene]);
  assert.deepEqual((await compile([0])).parts, [compiled]);
  assert.deepEqual(parts[0], {
    part: 3,
    status: "unsupported",
    diagnostic: "browser compile does not support Storybook",
  });
  assert.deepEqual(parts[2], {
    part: 2,
    status: "failed",
    diagnostic:
      "live/builtin.mockup.tsx:1:26: browser compile cannot import Node built-in node:path",
  });
  const entry = compiled.files.find(
    ({ name }) => name === compiled.modules[scene],
  );
  assert.match(entry?.text ?? "", /\bexport\s*\{[^}]*\bas start\s*\}/u);
  for (const file of compiled.files) {
    assert.match(file.name, /^(view|chunk)-[A-Z0-9]+\.js$/u);
    assert.equal(file.text.includes(sidecarFixture), false, file.name);
    assert.equal(
      file.text.includes(path.resolve("packages/mokly")),
      false,
      file.name,
    );
    assert.doesNotMatch(
      file.text,
      /sourceMappingURL|mokly:runtime|["']node:[^"']+["']/u,
    );
  }
});

test("the sidecar reports an unsupported browser compile for Vite", async (context) => {
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      vite: true,
      entryFiles: ["live/target.mockup.tsx"],
      storiesFiles: [],
      parts: [{}],
    }),
  );
  const result = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [0],
  });
  assert.deepEqual(result.parts, [
    {
      part: 0,
      status: "unsupported",
      diagnostic: "browser compile does not support Vite",
    },
  ]);
});
