import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { ReactElement } from "react";

import type { ThreadAnchor } from "../../../data/comments";
import { thread } from "../../data/comment-fixtures";

import { recorder } from "./viewer-harness";

const parts = () => import("../../../viewer/comments/parts");

const key = "ce104703a9377d67fc4d0f77b09cd80d2b54b51c433441eed266133081c1b94e";
const scope = {
  publicationId: "publication",
  screenPath: "app/home",
  viewport: "mobile" as const,
  colorScheme: "light" as const,
};
const onInstance: ThreadAnchor = {
  ...scope,
  part: { kind: "instance", key, title: "Button", instanceId: "hero" },
};

test("each thread on a part has one marker, and the draft adds its own", async () => {
  const { commentMarkers } = await import("../../../viewer/comments/pins");
  const markers = commentMarkers({
    threads: [
      thread({ id: "on-screen" }),
      thread({ id: "on-instance", anchor: onInstance }),
    ],
    filter: "open",
    places: () => "exact",
    selected: undefined,
    onOpen: () => undefined,
    draft: {
      anchor: {
        ...scope,
        part: {
          kind: "element",
          owner: null,
          path: [2],
          tag: "p",
          id: null,
          className: null,
          text: 3,
        },
      },
      reader: { name: "Cal", initials: "C", color: "pink" },
    },
  });
  assert.deepEqual(
    markers.map((marker) => [
      marker.id,
      "instance" in marker ? marker.instance : marker.element.tag,
    ]),
    [
      [
        "on-instance",
        {
          screenPath: "app/home",
          viewport: "mobile",
          colorScheme: "light",
          key,
        },
      ],
      ["draft", "p"],
    ],
  );
});

test("a marker's state gives the place words, and only an absent part is away", async () => {
  const { threadPlace } = await parts();
  const onPart = thread({ anchor: onInstance });
  const place = (state: Parameters<typeof threadPlace>[1]) =>
    threadPlace(onPart, state);
  assert.equal(place({ id: "x", status: "visible", match: "guess" }), "guess");
  assert.equal(place({ id: "x", status: "hidden" }), "exact");
  assert.equal(
    place({ id: "x", status: "unavailable", cause: "absent" }),
    "away",
  );
  assert.equal(
    threadPlace(thread({ anchor: onInstance, originExpired: true }), {
      id: "x",
      status: "unavailable",
      cause: "absent",
    }),
    "expired",
  );
  assert.equal(
    place({ id: "x", status: "unavailable", cause: "other-view" }),
    "hidden",
  );
  for (const cause of ["comparison", "pending", "unknown"] as const)
    assert.equal(place({ id: "x", status: "unavailable", cause }), "unknown");
  assert.equal(place(undefined), "unknown");
});

test("the pins of one part stand side by side", async () => {
  const { commentMarkers } = await import("../../../viewer/comments/pins");
  const markers = commentMarkers({
    threads: [
      thread({ id: "one", anchor: onInstance }),
      thread({ id: "two", anchor: onInstance }),
      thread({ id: "dark", anchor: { ...onInstance, colorScheme: "dark" } }),
    ],
    filter: "open",
    places: () => "exact",
    selected: undefined,
    onOpen: () => undefined,
    draft: undefined,
  });
  const before = markers.map(
    ({ content }) => (content as ReactElement<{ before: number }>).props.before,
  );
  assert.deepEqual(before, [0, 1, 0]);
});

test("Show it asks the viewer for the thread's view", async () => {
  const { useCommentStage } =
    await import("../../../viewer/comments/use-comment-stage");
  const did: string[] = [];
  const { result } = renderHook(() =>
    useCommentStage({ handle: () => recorder(did), open: undefined }),
  );
  act(() => result.current.showView(thread({ anchor: onInstance })));
  assert.deepEqual(did, ["show frame"]);
});

test("opening a thread shows its marker once the viewer places it, also one that no pin shows", async () => {
  const { useCommentStage } =
    await import("../../../viewer/comments/use-comment-stage");
  const did: string[] = [];
  const viewer = recorder(did);
  const open = thread({ id: "clipped", anchor: onInstance });
  const { result } = renderHook(() =>
    useCommentStage({ handle: () => viewer, open }),
  );
  act(() =>
    result.current.onMarkerChange([
      { id: "clipped", status: "unavailable", cause: "pending" },
    ]),
  );
  assert.deepEqual(did, []);
  act(() =>
    result.current.onMarkerChange([{ id: "clipped", status: "hidden" }]),
  );
  act(() =>
    result.current.onMarkerChange([{ id: "clipped", status: "visible" }]),
  );
  assert.deepEqual(did, ["show marker clipped"]);
});

test("the pins follow the list's filter, and the open thread keeps its pin", async () => {
  const { commentMarkers } = await import("../../../viewer/comments/pins");
  const pinned = (filter: "open" | "resolved" | "all", selected?: string) =>
    commentMarkers({
      threads: [
        thread({ id: "open", anchor: onInstance }),
        thread({ id: "resolved", anchor: onInstance, state: "resolved" }),
      ],
      filter,
      places: () => "exact",
      selected,
      onOpen: () => undefined,
      draft: undefined,
    }).map(({ id }) => id);
  assert.deepEqual(pinned("open"), ["open"]);
  assert.deepEqual(pinned("resolved"), ["resolved"]);
  assert.deepEqual(pinned("all"), ["open", "resolved"]);
  assert.deepEqual(pinned("open", "resolved"), ["open", "resolved"]);
});
