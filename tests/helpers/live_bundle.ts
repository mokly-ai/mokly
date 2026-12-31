import assert from "node:assert/strict";

import type { BundleLiveResult } from "../../packages/mokly/src/generated/sidecar/BundleLiveResult.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { LivePartResult } from "../../packages/mokly/src/generated/sidecar/LivePartResult.js";

import { bundleParams, installBindings, startSidecar } from "./sidecar.js";

export const scene = "live/scene.mockup.tsx#Scene";
export const target = "live/target.mockup.tsx#Target";
export const skin = "scene-scoped";

interface LiveFixture {
  generation: string;
  sidecar: ReturnType<typeof startSidecar>;
  compile(parts: number[]): Promise<BundleLiveResult>;
}

export async function liveFixture(
  context: Parameters<typeof startSidecar>[0],
): Promise<LiveFixture> {
  const sidecar = startSidecar(context, undefined, {
    ...process.env,
    NODE_ENV: "production",
  });
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      entryFiles: [
        scene.split("#")[0]!,
        target.split("#")[0]!,
        "live/builtin.mockup.tsx",
      ],
      storiesFiles: ["button.stories.tsx"],
      parts: [{ renderer: "live/renderer.tsx" }, {}, {}, {}],
      fileParts: {
        [scene.split("#")[0]!]: 0,
        [target.split("#")[0]!]: 1,
        "live/builtin.mockup.tsx": 2,
        "button.stories.tsx": 3,
      },
    }),
  );
  await sidecar.call("cssModules", {
    generation,
    classMaps: { "live/scene.module.css": { screen: skin } },
  });
  await installBindings(sidecar, generation, {
    [scene]: { path: "group/scene", title: "Scene" },
    [target]: { path: "group/target", title: "Target" },
  });
  return {
    generation,
    sidecar,
    compile: (parts: number[]) =>
      sidecar.call<BundleLiveResult>("bundleLive", { generation, parts }),
  };
}

export function compiledPart(
  part: LivePartResult | undefined,
): Extract<LivePartResult, { status: "compiled" }> {
  assert.equal(part?.status, "compiled", JSON.stringify(part));
  return part;
}
