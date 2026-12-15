import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { HistoryEntry } from "../../api/types";
import { readHistory } from "../../data/builds";
import type { ShownEntry } from "../../data/builds";
import { build } from "../viewer/build-fixtures";
import { publication } from "../viewer/fixtures";

const ref = { kind: "branch", name: "main" } as const;

/** A page of newer entries: two publications and a build that runs. */
const page: HistoryEntry[] = [
  { kind: "build", build: build({ id: "b-new" }) },
  { kind: "publication", publication: publication({ id: "p-new" }) },
  { kind: "publication", publication: publication({ id: "p-mid" }) },
];

/** The open publication, older than every entry of the page. */
const older = publication({ id: "p-old", publishedAt: "2025-03-02T10:05:00Z" });

/**
 * Reads History while the API answers the history page, one publication and
 * one build, and records each path it was asked for. `failing` names a path
 * the API answers with a server error.
 */
async function read(
  shown: ShownEntry,
  failing?: string,
): Promise<{
  result: Awaited<ReturnType<typeof readHistory>>;
  asked: string[];
}> {
  const asked: string[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  const interceptor: Middleware = {
    onRequest({ request }) {
      const path = new URL(request.url).pathname;
      asked.push(path);
      if (path === failing)
        return json({ error: { reason: "internal", message: "down" } }, 500);
      if (path.endsWith("/history"))
        return json({ items: page, nextCursor: "c" });
      if (path.endsWith("/publications/p-old")) return json(older);
      if (path.endsWith("/builds/b-old"))
        return json(build({ id: "b-old", state: "failed" }));
      if (path.endsWith("/builds/b-done"))
        return json(build({ id: "b-done", state: "published" }));
      return json({ error: { reason: "not-found", message: "" } }, 404);
    },
  };
  api.use(interceptor);
  try {
    return { result: await readHistory("proj", ref, shown), asked };
  } finally {
    api.eject(interceptor);
  }
}

test("a page that holds the open publication is History's whole read", async () => {
  const { result, asked } = await read({ publicationId: "p-mid" });
  assert.deepEqual(result, { items: page });
  assert.deepEqual(asked, ["/v1/projects/proj/history"]);
});

test("an open publication older than the page is read and pinned", async () => {
  const { result, asked } = await read({ publicationId: "p-old" });
  assert.deepEqual(result, {
    items: page,
    pinned: { kind: "publication", publication: older },
  });
  assert.deepEqual(asked, [
    "/v1/projects/proj/history",
    "/v1/projects/proj/publications/p-old",
  ]);
});

test("an open build missing from the page is pinned, unless it has published", async () => {
  const failed = await read({ buildId: "b-old" });
  assert.equal(failed.result.pinned?.kind, "build");
  // A published build is listed as its publication, so it has no row.
  const published = await read({ buildId: "b-done" });
  assert.deepEqual(published.result, { items: page });
  // A build on the page is History's whole read.
  const held = await read({ buildId: "b-new" });
  assert.deepEqual(held.asked, ["/v1/projects/proj/history"]);
});

test("a published build's page pins its publication, not the build", async () => {
  const { result } = await read({ publicationId: "p-old", buildId: "b-new" });
  assert.deepEqual(result.pinned, { kind: "publication", publication: older });
});

test("History still shows its page when the open entry's own read fails", async () => {
  const { result } = await read(
    { publicationId: "p-old" },
    "/v1/projects/proj/publications/p-old",
  );
  assert.deepEqual(result, { items: page });
});
