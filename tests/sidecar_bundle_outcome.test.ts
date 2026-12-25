import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleReply } from "../packages/mokly/src/generated/sidecar/BundleReply.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { startSidecar } from "./helpers/sidecar.js";
import { editSource } from "./helpers/sidecar_edit.js";

interface Project {
  params: BundleParams;
  edit(value: string): Promise<void>;
}

const compilers: Record<string, (context: TestContext) => Promise<Project>> = {
  async esbuild(context) {
    const { params, write } = await editSource(context);
    return {
      params,
      edit: (value) => write("entry.ts", `export const value='${value}';`),
    };
  },
  async Vite(context) {
    const { params, write } = await reviewFixture(context);
    return {
      params: { ...params, sourceRoot: await fs.realpath(params.sourceRoot) },
      edit: (value) => write("src/review.mockup.ts", reviewPage(`'${value}'`)),
    };
  },
};

for (const [compiler, project] of Object.entries(compilers))
  test(`a bundle reply says whether ${compiler} compiled or a compile was reused`, async (context) => {
    const { params, edit } = await project(context);
    const start = async () => {
      const sidecar = startSidecar(context, params.sourceRoot);
      await sidecar.call("hello");
      const bundle = <T extends BundleReply = BundleResult>(
        evaluation: string,
      ) =>
        sidecar.call<T>("bundle", {
          ...params,
          evaluation,
          capture: "serveEdit",
        });
      return { sidecar, bundle };
    };
    await edit("first");
    const live = await start();
    const outcomes = [
      (await live.bundle("first")).reused,
      (await live.bundle("styles")).reused,
    ];
    await edit("second");
    const edited = await live.bundle("edit");
    outcomes.push(edited.reused, (await live.bundle("edit")).reused);
    assert.deepEqual(outcomes, [false, true, false, true]);

    const warm = await start();
    await warm.sidecar.call("restoreGeneration", {
      generation: "restored",
      params: { ...params, evaluation: "edit" },
      compiled: edited.compiled,
      modules: edited.modules,
    });
    const short = await warm.bundle<BundleReply>("warm");
    assert.ok("restoredGeneration" in short);
    assert.equal(short.restoredGeneration, "restored");
    await warm.sidecar.call("dispose", { generation: "restored" });
    assert.equal((await warm.bundle("warm")).reused, true);
    await live.sidecar.call("shutdown");
    await warm.sidecar.call("shutdown");
  });
