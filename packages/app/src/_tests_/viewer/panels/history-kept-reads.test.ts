import "../../dom";
import "../../app-page";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, renderHook, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";
import type { ReactNode } from "react";

import { api } from "../../../api/client";
import type { PullRequest } from "../../../api/types";
import type { PublicationRef } from "../../../data/publications";
import { chromeSubject } from "../../../screens/viewer/subject";
import { useHistoryRead } from "../../../viewer/panels/history-read";
import {
  keptHistory,
  KeptPaletteReadsScope,
} from "../../../viewer/panels/kept-reads";
import type { KeptPaletteReads } from "../../../viewer/panels/kept-reads";
import { apiFailure } from "../../api-responses";
import { publication, pullRequest } from "../fixtures";
import { historyEntry } from "../history-fixtures";

/*
 * The history that a palette lists at once when it opens again: the last page
 * of the reference, and the pinned row of the commit on the stage alone.
 */

const sha = (digit: string) => digit.repeat(40);
/** A ready upload of a project without a repository link. */
const ready = (commit: string, id: string) =>
  historyEntry({ sha: commit, publicationId: id, uploadId: id });
let page = ["b", "c"].map((digit) => ready(sha(digit), "p-" + digit));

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
        commit === null ? page : ["p-1", "p-2"].map((id) => ready(commit, id));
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
  page = [ready(sha("a"), "p-2"), ...page];
  show({ commit: sha("b"), publicationId: "p-b" });
  await settled();
  held = new Promise((done) => (release = done));
  show({ commit: sha("a"), publicationId: "p-2" });
  assert.deepEqual(rows(), ["p-2 Current", "p-b", "p-c"]);

  // A page that holds only another upload of the commit keeps the kept row.
  show({ commit: sha("a"), publicationId: "p-1" });
  assert.deepEqual(rows(), ["p-2 Current", "p-b", "p-c"]);
  release();
  await settled();
  assert.deepEqual(rows(), ["p-1 pinned Current", "p-2", "p-b", "p-c"]);
  held = new Promise(() => {});
  show({ commit: sha("b"), publicationId: "p-b" });
  show({ commit: sha("a"), publicationId: "p-1" });
  assert.deepEqual(rows(), ["p-1 pinned Current", "p-2", "p-b", "p-c"]);
});

test("a kept row with no render gives way to its commit's row in a later page", () => {
  const reads: KeptPaletteReads = {
    refs: new Map(),
    history: new Map(),
    pinned: new Map(),
    archived: new Map(),
  };
  const newer = [historyEntry({ sha: sha("b"), publicationId: "p-b" })];
  const failed = historyEntry({ sha: sha("a"), failedBuildId: "b-1" });
  const stage = keptHistory(reads, "stage", "p-0");
  stage.set("main", { items: newer, pinned: failed });
  assert.deepEqual(stage.get("main"), { items: newer, pinned: failed });
  // A later upload of the commit brings its one row into the page.
  const items = [
    historyEntry({ sha: sha("a"), publicationId: "p-1" }),
    ...newer,
  ];
  keptHistory(reads, "another stage", "p-1").set("main", { items });
  assert.deepEqual(stage.get("main"), { items });
  // The upload on the stage keeps its row, also when it failed, and another
  // upload that stands for the commit gives way.
  const upload = (uploadId: string) =>
    historyEntry({ sha: sha("a"), uploadId, uploadFailed: true });
  stage.set("main", { items, pinned: upload("p-0") });
  assert.deepEqual(stage.get("main"), { items, pinned: upload("p-0") });
  stage.set("main", { items, pinned: upload("p-2") });
  assert.deepEqual(stage.get("main"), { items });
  // A linked project has one row for the commit, which names a newer render.
  const linked = historyEntry({ sha: sha("a"), publicationId: "p-0" });
  stage.set("main", { items, pinned: linked });
  assert.deepEqual(stage.get("main"), { items });
});

test("a pull request keeps its History page when its title arrives or changes", async (t) => {
  let held = Promise.resolve();
  const answering: Middleware = {
    async onRequest({ request }) {
      const number = new URL(request.url).searchParams.get("pullRequest");
      await held;
      return Response.json({
        items: [historyEntry({ publicationId: "p-of-" + number })],
        nextCursor: null,
      });
    },
  };
  api.use(answering);
  t.after(() => api.eject(answering));

  /** The rows that the open palette lists. */
  let rows: string[] = [];
  function Palette({ pull, number }: { pull?: PullRequest; number: number }) {
    const publicationRef: PublicationRef = { kind: "pull-request", number };
    const { label } = chromeSubject({
      entry: { kind: "publication", publication: publication() },
      publicationRef,
      pullRequest: pull,
    });
    rows = useHistoryRead({
      projectId: "project",
      workspaceSlug: "acme",
      projectSlug: "shop",
      refLabel: label,
      publicationRef,
      onFollow: () => undefined,
    }).rows.map(({ id }) => id);
    return null;
  }
  /** The project's pages, with a palette of its own for each `opening`. */
  const pages = (opening: number, pull?: PullRequest, number = 4) =>
    createElement(KeptPaletteReadsScope, {
      reader: "reader",
      children: createElement(Palette, { key: opening, pull, number }),
    });
  const view = render(pages(1));
  t.after(view.unmount);
  await waitFor(() => assert.deepEqual(rows, ["p-of-4"]));
  held = new Promise(() => {});
  view.rerender(pages(2));
  assert.deepEqual(rows, ["p-of-4"]);
  view.rerender(pages(3, pullRequest()));
  assert.deepEqual(rows, ["p-of-4"]);
  view.rerender(pages(4, pullRequest({ title: "Host the viewer again" })));
  assert.deepEqual(rows, ["p-of-4"]);
  // Another pull request lists its own page only.
  let release = () => {};
  held = new Promise((done) => (release = done));
  view.rerender(pages(5, undefined, 5));
  assert.deepEqual(rows, []);
  release();
  await waitFor(() => assert.deepEqual(rows, ["p-of-5"]));
});
