import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import { useDraftFiles } from "../../../viewer/agent/use-draft-files";
import { heldUploads } from "../../data/upload-double";

/* The files of a composer over its life, without the composer around them. */

const file = (name: string) => new File(["hi"], name);

test("each place keeps its own files, and another branch drops them all and stops their uploads", async (t) => {
  const uploads = heldUploads(t);
  const { result, rerender } = renderHook(
    ({ scope }) => useDraftFiles("project", scope),
    { initialProps: { scope: "one" } },
  );
  const names = (place: string) =>
    result.current(place).files.map(({ source }) => source.name);
  await act(async () => result.current("draft").add([file("a.log")]));
  await act(async () => result.current("session").add([file("b.log")]));
  assert.deepEqual([names("draft"), names("session")], [["a.log"], ["b.log"]]);
  await act(async () => rerender({ scope: "two" }));
  await act(async () => rerender({ scope: "one" }));
  assert.deepEqual([names("draft"), names("session")], [[], []]);
  assert.deepEqual(
    uploads.map((upload) => upload.aborted),
    [true, true],
  );
});

test("the files that a closed dialog kept come back: an uploaded one as it was, and one that had not uploaded again", async (t) => {
  const uploads = heldUploads(t);
  const first = renderHook(() => useDraftFiles("project", "dialog"));
  await act(async () =>
    first.result.current("").add([file("a.log"), file("b.log")]),
  );
  await act(async () => uploads[0]?.accept("a"));
  const kept = first.result.current("").files;
  first.unmount();
  assert.equal(uploads[1]?.aborted, true);

  const next = renderHook(() => useDraftFiles("project", "dialog", kept));
  await act(async () => undefined);
  assert.equal(uploads.length, 3);
  assert.equal(next.result.current("").held, true);
  await act(async () => uploads[2]?.accept("b"));
  const sent: (readonly string[])[] = [];
  next.result.current("").send((ids) => sent.push(ids) > 0);
  assert.deepEqual(sent, [["a", "b"]]);
  assert.equal(next.result.current("").held, false);
});
