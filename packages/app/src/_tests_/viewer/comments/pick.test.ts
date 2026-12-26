import "../../dom";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";

import type { ElementRef, EntryDetail, EntryDetailV6 } from "@mokly/viewer";

import { recorder } from "./viewer-harness";

const picks = () => import("../../../viewer/comments/pick");

/** A family detail file, whose decoded usage gives this key to "inner". */
const family = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../docs/protocol/fixtures/detail-records/family.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as EntryDetailV6;
const key = "ce104703a9377d67fc4d0f77b09cd80d2b54b51c433441eed266133081c1b94e";
const element: ElementRef = {
  screenPath: "app/home",
  viewport: "mobile",
  colorScheme: "light",
  owner: { kind: "instance", key, copy: 0 },
  path: [0, 1],
  tag: "h2",
  id: null,
  className: "card-title",
  text: 7,
};

async function detailEntry() {
  const { decodeEntryDetail } = await import("@mokly/viewer");
  const entry = decodeEntryDetail(family)[0];
  assert.ok(entry);
  return entry;
}

test("a pick closes the sheet, and its end opens it with the instance chosen", async () => {
  const { useCommentPick } = await picks();
  const entry = await detailEntry();
  const did: string[] = [];
  const viewer = recorder(did);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      commit: "a".repeat(40),
      detail: async () => entry,
      titles: new Map([["box", "Box"]]),
      scope: "publication app/home",
    }),
  );
  act(() => result.current.start());
  assert.equal(result.current.picking, true);
  assert.deepEqual(did, ["hide", "start element"]);
  act(() => result.current.onPickEnd({ reason: "selected", element }));
  assert.equal(result.current.picking, false);
  assert.deepEqual(did.slice(2), ["show"]);
  await waitFor(() => assert.equal(result.current.choice, "instance"));
  assert.deepEqual(result.current.anchor?.part, {
    kind: "instance",
    key,
    title: "Box",
    instanceId: "inner",
  });
  act(() => result.current.choose("element"));
  assert.equal(result.current.anchor?.part.kind, "element");
});

test("the late answer of an earlier pick changes nothing of the newer one", async () => {
  const { useCommentPick } = await picks();
  const entry = await detailEntry();
  const answers: ((file: EntryDetail) => void)[] = [];
  const viewer = recorder([]);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      commit: "a".repeat(40),
      detail: () => new Promise((done) => answers.push(done)),
      titles: new Map([["box", "Box"]]),
      scope: "late answer",
    }),
  );
  const pick = (picked: ElementRef) => {
    act(() => result.current.start());
    act(() =>
      result.current.onPickEnd({ reason: "selected", element: picked }),
    );
  };
  pick(element);
  assert.equal(result.current.pending, true);
  pick({ ...element, owner: null });
  await waitFor(() => assert.equal(result.current.pending, false));
  await act(async () => answers[0]?.(entry));
  assert.equal(result.current.choice, "element");
  assert.equal(result.current.picked?.instance, undefined);
  assert.deepEqual(result.current.anchor, result.current.picked?.element);
});

test("a choice of the reader ends the wait for the picked instance and stays", async () => {
  const { useCommentPick } = await picks();
  const entry = await detailEntry();
  let answer: (file: EntryDetail) => void = () => undefined;
  const viewer = recorder([]);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      commit: "a".repeat(40),
      detail: () => new Promise((done) => (answer = done)),
      titles: new Map([["box", "Box"]]),
      scope: "early choice",
    }),
  );
  act(() => result.current.start());
  act(() => result.current.onPickEnd({ reason: "selected", element }));
  act(() => result.current.choose("screen"));
  assert.equal(result.current.pending, false);
  await act(async () => answer(entry));
  await waitFor(() => assert.ok(result.current.picked?.instance));
  assert.equal(result.current.choice, "screen");
  assert.equal(result.current.anchor, undefined);
});

test("Cancel ends the pick, which opens the sheet with no part", async () => {
  const { useCommentPick } = await picks();
  const did: string[] = [];
  const viewer = recorder(did);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      commit: "a".repeat(40),
      detail: undefined,
      titles: new Map(),
      scope: "publication app/home",
    }),
  );
  act(() => result.current.start());
  act(() => result.current.cancel());
  act(() => result.current.onPickEnd({ reason: "cancelled" }));
  assert.deepEqual(did, ["hide", "start element", "cancel", "show"]);
  assert.equal(result.current.picked, undefined);
  assert.equal(result.current.anchor, undefined);
});

test("a selected event cannot anchor a pick once its catalogue is replaced", async () => {
  const { useCommentPick } = await picks();
  const entry = await detailEntry();
  const did: string[] = [];
  const viewer = recorder(did);
  let current = "a";
  const { result, rerender } = renderHook(
    ({ source }) =>
      useCommentPick({
        handle: () => viewer,
        commit: source.repeat(40),
        detail: async () => entry,
        ownsDetail: () => source === current,
        titles: new Map([["box", "Box " + source]]),
        scope: "snapshot pick",
      }),
    { initialProps: { source: current } },
  );
  const anchor = () => result.current.anchor;
  act(() => result.current.start());
  current = "b";
  act(() => result.current.onPickEnd({ reason: "selected", element }));
  assert.equal(anchor(), undefined);
  assert.deepEqual(did, ["hide", "start element", "show"]);

  rerender({ source: current });
  act(() => result.current.start());
  await act(async () =>
    result.current.onPickEnd({ reason: "selected", element }),
  );
  assert.equal(anchor()?.commit, "b".repeat(40));
  assert.deepEqual(anchor()?.part, {
    kind: "instance",
    key,
    title: "Box b",
    instanceId: "inner",
  });
});
