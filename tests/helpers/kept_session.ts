import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleRequest } from "../../packages/mokly/src/generated/sidecar/BundleRequest.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import { unmeasured } from "../../packages/mokly/src/sidecar/measurements.js";
import { Session } from "../../packages/mokly/src/sidecar/session.js";

import { countedKept } from "./kept_context.js";

/**
 * A session after `hello` over the counted kept context of `countedKept`, with
 * its counts. `request` sends one `bundle` request and gives its reply and
 * whether the request compiled with esbuild. The session ends with the test,
 * also when an assertion fails, and its end disposes of the kept context.
 */
export async function countedSession(context: TestContext) {
  const { kept, counts } = countedKept();
  const operations: string[] = [];
  const session = new Session(
    "test",
    () => {},
    build,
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
