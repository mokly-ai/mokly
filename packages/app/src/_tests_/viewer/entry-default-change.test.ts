import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { everyBranch } from "../../data/publications";
import { resolveEntry } from "../../viewer/entry";

import { branchRow } from "./build-fixtures";
import { noRouteList, reads, readTarget } from "./entry-resolution-fixture";

test("a project address keeps the branch that the first page gave as the default when the default changes before the next page", async () => {
  const release = branchRow("release", { latestPublicationId: "ready" });
  const first = [release, branchRow("alpha", { latestPublicationId: "old" })];
  // `beta` is the default now, so `release` stands among the names.
  const later = [branchRow("beta"), release];
  const interceptor: Middleware = {
    onRequest({ request }) {
      const next = new URL(request.url).searchParams.has("cursor");
      return Response.json({
        items: next ? later : first,
        nextCursor: next ? null : "later",
      });
    },
  };
  api.use(interceptor);
  try {
    assert.deepEqual(
      await resolveEntry(
        { projectId: "project", publishingAllowed: true, viewSandbox: false },
        { ...reads().double, everyBranch },
        noRouteList,
        undefined,
      ),
      {
        kind: "publication",
        publication: readTarget,
        reference: { kind: "branch", name: "release" },
      },
    );
  } finally {
    api.eject(interceptor);
  }
});
