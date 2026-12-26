import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";
import type { ReactNode } from "react";

import { api } from "../../../api/client";
import { useHistoryRead } from "../../../viewer/panels/history-read";
import { KeptPaletteReadsScope } from "../../../viewer/panels/kept-reads";
import { apiFailure } from "../../api-responses";
import { historyEntry } from "../history-fixtures";

/*
 * The history that a palette lists at once when it opens again: the last page
 * of the reference, and the pinned row of the commit on the stage alone.
 */

const sha = (digit: string) => digit.repeat(40);
let page = ["b", "c"].map((digit) =>
  historyEntry({ sha: sha(digit), publicationId: "p-" + digit }),
);

test("a palette that opens again pins the commit on the stage, and never the commit of an earlier stage", async (t) => {
  /** Holds the answers of a palette that opens again. */
  let held = Promise.resolve();
  let busy = false;
  const answering: Middleware = {
    async onRequest({ request }) {
      const commit = new URL(request.url).searchParams.get("commit");
      await held;
      if (busy) {
        const { status, body } = apiFailure("unavailable");
        return new Response(body, { status });
      }
      const items =
        commit === null
          ? page
          : ["p-1", "p-2"].map((publicationId) =>
              historyEntry({ sha: commit, publicationId }),
            );
      return Response.json({ items, nextCursor: null });
    },
  };
  api.use(answering);
  t.after(() => api.eject(answering));

  /** Whether the palette is open, and what the stage shows beneath it. */
  interface Stage {
    open: boolean;
    commit: string;
    publicationId: string;
  }
  let stage: Stage = { open: true, commit: sha("a"), publicationId: "p-1" };
  const palette = () =>
    renderHook(
      () =>
        useHistoryRead(
          {
            projectId: "project",
            workspaceSlug: "acme",
            projectSlug: "shop",
            refLabel: "main",
            publicationRef: { kind: "branch", name: "main" },
            shownCommit: stage.commit,
            publicationId: stage.publicationId,
            onFollow: () => undefined,
          },
          stage.open,
        ),
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          createElement(KeptPaletteReadsScope, { reader: "reader", children }),
      },
    );
  const view = palette();
  t.after(view.unmount);
  const show = (next: Partial<Stage>) => {
    stage = { ...stage, ...next };
    view.rerender();
  };
  const rows = () =>
    view.result.current.rows.map(({ id, pinned, mark }) =>
      [id, pinned && "pinned", mark].filter(Boolean).join(" "),
    );
  const settled = () =>
    waitFor(() => {
      const { state } = view.result.current;
      assert.equal(state.status, "ready");
      assert.equal(state.status === "ready" && state.refreshing, undefined);
    });

  await settled();
  assert.deepEqual(rows(), ["p-1 pinned Current", "p-b", "p-c"]);

  // The page of the reference stays, without the row of the earlier commit.
  let release = () => {};
  held = new Promise((done) => (release = done));
  show({ commit: sha("b"), publicationId: "p-b" });
  assert.deepEqual(rows(), ["p-b Current", "p-c"]);
  // Another upload of the same commit is another row.
  show({ commit: sha("a"), publicationId: "p-2" });
  assert.deepEqual(rows(), ["p-b", "p-c"]);
  // The stage that the kept row describes still pins it at once.
  show({ commit: sha("a"), publicationId: "p-1" });
  assert.deepEqual(rows(), ["p-1 pinned Current", "p-b", "p-c"]);

  show({ commit: sha("a"), publicationId: "p-2" });
  release();
  await settled();
  assert.deepEqual(rows(), ["p-2 pinned Current", "p-b", "p-c"]);

  // A failed read forgets its pinned row, and leaves the other stages theirs.
  busy = true;
  show({ commit: sha("a"), publicationId: "p-1" });
  await waitFor(() => assert.equal(view.result.current.state.status, "error"));
  busy = false;
  show({ commit: sha("b"), publicationId: "p-b" });
  await settled();
  held = new Promise((done) => (release = done));
  show({ commit: sha("a"), publicationId: "p-1" });
  assert.deepEqual(rows(), ["p-b", "p-c"]);
  show({ commit: sha("a"), publicationId: "p-2" });
  assert.deepEqual(rows(), ["p-2 pinned Current", "p-b", "p-c"]);
  release();
  await settled();

  // A later page that holds the commit lists its row once.
  page = [historyEntry({ sha: sha("a"), publicationId: "p-2" }), ...page];
  show({ commit: sha("b"), publicationId: "p-b" });
  await settled();
  held = new Promise(() => {});
  show({ commit: sha("a"), publicationId: "p-2" });
  assert.deepEqual(rows(), ["p-2 Current", "p-b", "p-c"]);
});
