import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { differingFields } from "./helpers/kept_context.js";
import { countedSession } from "./helpers/kept_session.js";
import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  fingerprint,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { guardedFixture } from "./helpers/plan_capture.js";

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
  const { params, plan } = await guardedFixture(context);
  const { counts, request } = await countedSession(context);
  await request(1, { ...params, capture: "serveEdit", plan });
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

test("endService is no bundle setting: a request with it reuses a restored generation of the plain settings", async (context) => {
  const params = nativeParams(await plainRoot(context));
  const source = await countedSession(context);
  const stored = (await source.request(1, params)).reply;
  const { session, request } = await countedSession(context);
  // A warm build installs the stored recipe, then sends its bundle request.
  await session.call({
    id: 1,
    method: "restoreGeneration",
    params: {
      generation: "restore:stored",
      params,
      compiled: stored.compiled,
      modules: stored.modules,
    },
  });
  const warm = await request(2, { ...params, endService: true });
  assert.deepEqual(
    { reply: warm.reply, compiled: warm.compiled },
    {
      reply: {
        generation: stored.generation,
        restoredGeneration: "restore:stored",
        readStates: stored.readStates,
      },
      compiled: false,
    },
  );
});

test("endService is no bundle setting: a later request without it reuses the generation of a request with it", async (context) => {
  const params = nativeParams(await plainRoot(context));
  const { request } = await countedSession(context);
  const first = await request(1, { ...params, endService: true });
  const second = await request(2, params);
  assert.deepEqual(
    {
      generation: second.reply.generation,
      compiled: [first.compiled, second.compiled],
    },
    { generation: first.reply.generation, compiled: [true, false] },
  );
});
