import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { nativeRoot, write } from "./helpers/native_resolution.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";

test("a preview file that throws while the bundle evaluates is in the failure's file list", async (context) => {
  const root = await nativeRoot(context);
  const files = {
    "ui/ui.stories.tsx": "export const Primary = {};",
    "specs/default.stories.tsx": "export const Primary = {};",
    "ui/.storybook/preview.ts": 'throw new Error("The preview is broken.");',
    ".storybook/preview.ts": "export default {};",
  };
  for (const [file, content] of Object.entries(files))
    await write(path.join(root, file), content);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      entryFiles: [],
      storiesFiles: ["ui/ui.stories.tsx", "specs/default.stories.tsx"],
      parts: [{ storybook: "ui/.storybook" }, { storybook: ".storybook" }],
      fileParts: { "ui/ui.stories.tsx": 0, "specs/default.stories.tsx": 1 },
      sourceRoot: root,
    }),
  );
  await sidecar.call("cssModules", { generation, classMaps: {} });

  await assert.rejects(installBindings(sidecar, generation), {
    code: "bundle-failed",
    message:
      "ui/ui.stories.tsx, specs/default.stories.tsx, .storybook/preview.ts, ui/.storybook/preview.ts: The preview is broken.",
  });
});
