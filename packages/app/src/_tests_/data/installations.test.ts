import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { listConfigPaths } from "../../data/installations";

const repositoryId = "0199a1b2-0000-7000-8000-000000000042";

/** Answer every API request with `body`, recording each one. */
function answering(body: unknown) {
  const sent: Request[] = [];
  const interceptor: Middleware = {
    onRequest({ request }) {
      sent.push(request);
      return new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
      });
    },
  };
  return { sent, interceptor };
}

test("the config paths read asks once for the chosen repository's paths", async () => {
  const paths = {
    paths: ["apps/web/mokly.config.json", "packages/ui/mokly.config.json"],
    complete: true,
  };
  const { sent, interceptor } = answering(paths);
  api.use(interceptor);
  try {
    assert.deepEqual(await listConfigPaths(repositoryId), paths);
    assert.deepEqual(
      sent.map((request) => [request.method, new URL(request.url).pathname]),
      [["GET", `/v1/github/repositories/${repositoryId}/config-paths`]],
    );
  } finally {
    api.eject(interceptor);
  }
});
