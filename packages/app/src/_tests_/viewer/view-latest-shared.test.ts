import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

test("View latest follows the address's branch when another branch uploaded the shown commit", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const shown = publication({ id: "shared", branch: "feature" });
  const moved = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
  const rows = [
    branchRow("feature", { headSha: moved }),
    branchRow("main", { headSha: shown.headSha }),
  ];
  const interceptor: Middleware = {
    onRequest: ({ schemaPath }) =>
      Response.json({
        items:
          schemaPath === "/v1/projects/{projectId}/branches"
            ? rows
            : [publication({ id: "next", headSha: moved })],
        nextCursor: null,
      }),
  };
  api.use(interceptor);
  t.after(() => api.eject(interceptor));
  const project = {
    id: "project",
    workspaceSlug: "acme",
    slug: "web",
    repositoryConnected: true,
    publishingAllowed: true,
  };
  const { result, unmount } = renderHook(() =>
    useViewLatest(
      project,
      { kind: "publication", publication: shown },
      { ref: { kind: "branch", name: "main" }, viewSandbox: false },
      { follow: () => undefined, reload: () => undefined },
      false,
    ),
  );
  t.after(unmount);
  const poll = () =>
    act(async () => {
      t.mock.timers.tick(latestPollIntervalMs);
      await new Promise((resolve) => setImmediate(resolve));
    });

  const offer = () => result.current.offer;
  await poll();
  assert.equal(offer(), undefined);

  rows[1] = branchRow("main", { headSha: moved });
  await poll();
  assert.equal(offer()?.sha, moved.slice(0, 7));
  assert.equal(offer()?.state, "ready");
});
