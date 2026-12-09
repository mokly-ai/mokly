import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import * as esbuild from "esbuild";

import type { BundleRequest } from "../packages/mokly/src/generated/sidecar/BundleRequest.js";
import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { KeptContext } from "../packages/mokly/src/sidecar/kept-context.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";
import { Session } from "../packages/mokly/src/sidecar/session.js";

import { differingFields } from "./helpers/kept_context.js";
import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  fingerprint,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { planCapture } from "./helpers/plan_capture.js";

/**
 * A session after `hello`, whose kept context counts each build context that
 * it creates and each end of the esbuild service. Each end calls esbuild's
 * real `stop`. `request` sends one `bundle` request and gives its reply and
 * whether the request compiled with esbuild.
 */
async function countedSession(context: TestContext) {
  const counts = { created: 0, stopped: 0 };
  const kept = new KeptContext(
    (options) => {
      counts.created += 1;
      return esbuild.context(options);
    },
    async () => {
      counts.stopped += 1;
      await esbuild.stop();
    },
  );
  const operations: string[] = [];
  const session = new Session(
    "test",
    () => {},
    esbuild.build,
    (operation) => operations.push(operation),
    unmeasured,
    () => {},
    undefined,
    undefined,
    kept,
  );
  context.after(() => session.dispose());
  await session.call({ id: 0, method: "hello", params: {} });
  const request = async (id: number, params: BundleRequest) => {
    const before = operations.length;
    const reply = await session.call({ id, method: "bundle", params });
    return {
      reply: reply as BundleResult,
      compiled: operations.slice(before).includes("esbuild"),
    };
  };
  return { session, counts, request };
}

/** A fixture whose entry module exports one constant. */
async function plainRoot(context: TestContext): Promise<string> {
  matureMetadata(context);
  const root = await nativeRoot(context);
  await write(path.join(root, "entry.mjs"), 'export const label = "one";');
  return root;
}

test("a bundle request with endService ends the esbuild service, and a later compile in the process gives the same result", async (context) => {
  const params = {
    ...nativeParams(await plainRoot(context)),
    endService: true,
  };
  const { session, counts, request } = await countedSession(context);
  const first = await request(1, params);
  const stopped = [counts.stopped];
  await session.call({
    id: 2,
    method: "dispose",
    params: { generation: first.reply.generation },
  });
  const second = await request(3, params);
  stopped.push(counts.stopped);
  assert.deepEqual(
    {
      stopped,
      compiled: [first.compiled, second.compiled],
      differing: differingFields(
        fingerprint(first.reply),
        fingerprint(second.reply),
      ),
    },
    { stopped: [1, 2], compiled: [true, true], differing: [] },
  );
});

test("a bundle request with endService keeps the esbuild service while the process keeps a build context", async (context) => {
  matureMetadata(context);
  const root = await nativeRoot(context);
  // esbuild resolves the extensionless "./screen" itself in a guarded attempt.
  await write(path.join(root, "screen.js"), 'export const label = "one";');
  await write(
    path.join(root, "entry.mjs"),
    'export { label } from "./screen";',
  );
  const params = nativeParams(root);
  const captured = await bundle(
    params,
    esbuild.build,
    undefined,
    planCapture(root),
  );
  assert.ok(captured.result.plan, "the captured compile must return its plan");
  const { counts, request } = await countedSession(context);
  await request(1, {
    ...params,
    capture: "serveEdit",
    plan: captured.result.plan,
  });
  const full = await request(2, { ...params, endService: true });
  assert.deepEqual(
    {
      created: counts.created,
      compiled: full.compiled,
      stopped: counts.stopped,
    },
    { created: 1, compiled: true, stopped: 0 },
  );
});

test("a bundle request without endService keeps the esbuild service", async (context) => {
  const params = nativeParams(await plainRoot(context));
  const { counts, request } = await countedSession(context);
  const { compiled } = await request(1, params);
  assert.deepEqual(
    { compiled, stopped: counts.stopped },
    { compiled: true, stopped: 0 },
  );
});

test("a failed bundle request with endService ends the esbuild service", async (context) => {
  const root = await plainRoot(context);
  await write(path.join(root, "entry.mjs"), "export const = ;");
  const { counts, request } = await countedSession(context);
  await assert.rejects(
    request(1, { ...nativeParams(root), endService: true }),
    { code: "bundle-failed" },
  );
  assert.equal(counts.stopped, 1);
});

test("a Vite bundle request with endService keeps the esbuild service", async (context) => {
  const root = await plainRoot(context);
  const { counts, request } = await countedSession(context);
  await assert.rejects(
    request(1, { ...nativeParams(root, { vite: true }), endService: true }),
    { code: "bundle-failed" },
  );
  assert.equal(counts.stopped, 0);
});
