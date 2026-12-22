import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { api } from "../../api/client";
import { latestPollIntervalMs, useViewLatest } from "../../viewer/latest";

import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

test("View latest follows the address's branch when another branch uploaded the shown commit", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const rows = [
    branchRow("feature", { latestPublicationId: "feature-next" }),
    branchRow("main", { latestPublicationId: "shared" }),
  ];
  const interceptor = {
    onRequest: () => Response.json({ items: rows, nextCursor: null }),
  };
  api.use(interceptor);
  t.after(() => api.eject(interceptor));
  const shown = publication({ id: "shared", branch: "feature" });
  const project = { id: "project", workspaceSlug: "acme", slug: "web" };
  const { result, unmount } = renderHook(() =>
    useViewLatest(
      project,
      { kind: "publication", publication: shown },
      { ref: { kind: "branch", name: "main" } },
      { follow: () => undefined, reload: () => undefined },
    ),
  );
  t.after(unmount);
  const poll = () =>
    act(async () => {
      t.mock.timers.tick(latestPollIntervalMs);
      await new Promise((resolve) => setImmediate(resolve));
    });

  await poll();
  assert.equal(result.current, undefined);

  rows[1] = branchRow("main", { latestPublicationId: "main-next" });
  await poll();
  assert.equal(typeof result.current, "function");
});
