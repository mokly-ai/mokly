import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleLiveResult } from "../packages/mokly/src/generated/sidecar/BundleLiveResult.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { compiledPart } from "./helpers/live_bundle.js";
import { nativeRoot, write } from "./helpers/native_resolution.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";

test("Node imports leave the affected definitions static, but other errors fail the part", async (context) => {
  const root = await nativeRoot(context);
  const healthy = "healthy.mockup.tsx";
  const direct = "direct.mockup.tsx";
  const transitive = "transitive.mockup.tsx";
  const broken = "broken.mockup.tsx";
  const screen = (name: string, expression: string) =>
    `defineScreen({ title: "${name}", description: "A live view.", render: () => <p>{${expression}}</p> })`;
  const authoring = 'import { defineScreen } from "@mokly/mokly";';
  const files = {
    [healthy]: `${authoring}\nexport default ${screen("Healthy", '"available-view-marker"')};`,
    [direct]: `import { basename } from "node:path";\n${authoring}\nexport default ${screen("Direct", 'basename("only-direct-marker")')};`,
    [transitive]: `import { label } from "./middle";\n${authoring}\nexport default ${screen("Transitive", "label()")};`,
    "middle.ts": 'export { label } from "./last";',
    "last.ts":
      'import { platform } from "platform-api";\nexport const label = () => "only-transitive-marker " + platform();',
    [broken]: [
      'import label from "path";',
      'import { basename } from "node:path";',
      authoring,
      `export default ${screen("Broken", "basename(label)")};`,
    ].join("\n"),
    "node_modules/browser-failure/package.json": JSON.stringify({
      exports: { node: "./present.cjs", browser: "./missing.js" },
    }),
    "node_modules/browser-failure/present.cjs": 'module.exports = "server";',
  };
  await Promise.all(
    Object.entries(files).map(([file, text]) =>
      write(path.join(root, file), text),
    ),
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      entryFiles: [healthy, direct, transitive, broken],
      storiesFiles: [],
      parts: [{}, {}],
      fileParts: { [healthy]: 0, [direct]: 0, [transitive]: 0, [broken]: 1 },
      moduleResolution: {
        ...bundleParams().moduleResolution,
        aliases: { path: "browser-failure", "platform-api": "os" },
      },
    }),
  );
  await installBindings(sidecar, generation);

  const { parts } = await sidecar.call<BundleLiveResult>("bundleLive", {
    generation,
    parts: [1, 0],
  });
  const available = compiledPart(parts[1]);
  assert.deepEqual(Object.keys(available.modules), [`${healthy}#default`]);
  assert.deepEqual(available.unavailable, {
    [`${direct}#default`]:
      "direct.mockup.tsx:1:26: browser compile cannot import Node built-in node:path",
    [`${transitive}#default`]:
      "last.ts:1:26: browser compile cannot import Node built-in os",
  });
  const code = available.files.map(({ text }) => text).join("\n");
  assert.match(code, /available-view-marker/u);
  assert.doesNotMatch(code, /only-(direct|transitive)-marker|node:path/u);
  const failed = parts[0];
  assert.equal(failed?.status, "failed", JSON.stringify(failed));
  assert.match(
    failed.diagnostic,
    /broken\.mockup\.tsx:1:19: Could not resolve "path"/u,
  );
});
