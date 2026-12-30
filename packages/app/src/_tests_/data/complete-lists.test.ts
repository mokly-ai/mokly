import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { listProjects } from "../../data/projects";
import { listWorkspaces } from "../../data/workspaces";

/**
 * The lists that a reader searches or chooses from whole, answered here at the
 * API client, page by page. Each has 21 pages of one row, so neither the first
 * page nor the reference lists' cap of 20 pages ends the read.
 */

const pageCount = 21;

/** The cursor of each page, which tells nothing about the page's number. */
const cursors = Array.from({ length: pageCount }, (_unused, index) =>
  index === 0 ? null : "after-" + String.fromCharCode(96 + index),
);

for (const [name, path, read] of [
  ["workspace", "/v1/workspaces", () => listWorkspaces()],
  [
    "project of a workspace",
    "/v1/workspaces/w1/projects",
    () => listProjects("w1"),
  ],
] as const) {
  test(`the list holds every ${name}, page after page`, async () => {
    const asked: (string | null)[] = [];
    const interceptor: Middleware = {
      onRequest({ request }) {
        const url = new URL(request.url);
        const cursor = url.searchParams.get("cursor");
        const at = cursors.indexOf(cursor);
        // A page that the API never offered, or one read again, would keep an
        // endless read running, so it ends the test.
        assert.equal(url.pathname, path);
        assert.ok(at >= 0 && !asked.includes(cursor), `asked for ${cursor}`);
        asked.push(cursor);
        return Response.json({
          items: [{ id: "row-" + at }],
          nextCursor: cursors[at + 1] ?? null,
        });
      },
    };
    api.use(interceptor);
    try {
      const listed = await read();
      assert.deepEqual(
        listed.map(({ id }) => id),
        cursors.map((_unused, index) => "row-" + index),
      );
      assert.deepEqual(asked, cursors);
    } finally {
      api.eject(interceptor);
    }
  });
}
