import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import type { TestContext } from "node:test";

import type { ReviewFixture } from "./vite_review.js";

/** Hold a config at `wait` until the test answers the request that it sends. */
export async function setupGate(context: TestContext) {
  const server = createServer();
  const arrival = new Promise<ServerResponse>((resolve) =>
    server.once("request", (_request, response) => resolve(response)),
  );
  context.after(() => {
    server.close();
    server.closeAllConnections();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    arrival,
    wait: `await fetch('http://127.0.0.1:${address.port}/')`,
  };
}

export async function rejectSetupEdit(
  fixture: ReviewFixture,
  gate: Awaited<ReturnType<typeof setupGate>>,
  file: string,
  edit: () => Promise<void>,
) {
  const bundle = fixture.compile();
  const response = await Promise.race([gate.arrival, bundle]);
  assert.ok("end" in response, "setup must reach the gate before it completes");
  try {
    await edit();
  } finally {
    response.end();
  }
  await assert.rejects(bundle, (error: Error) => {
    assert.ok(error.message.includes(file), error.message);
    assert.match(error.message, /changed during compilation/);
    return true;
  });
}
