import "../../dom";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";

import type {
  ElementRef,
  EntryDetailV5,
  MoklyViewerHandle,
} from "@mokly/viewer";

import type { ThreadAnchor } from "../../../data/comments";
import { thread } from "../../data/comment-fixtures";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});
const parts = () => import("../../../viewer/comments/parts");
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
) as EntryDetailV5;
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

/** A handle that records what the pick asks of the viewer. */
function recorder(did: string[]): MoklyViewerHandle {
  const nothing = async () => undefined;
  return {
    select: () => undefined,
    highlightInstance: nothing,
    highlightInstances: nothing,
    highlightElements: nothing,
    scrollToInstance: nothing,
    scrollToElement: nothing,
    startPick: async (target) => {
      did.push("start " + String(target));
    },
    cancelPick: () => did.push("cancel"),
    setStageView: () => undefined,
    showPanel: () => did.push("show"),
    hidePanel: () => did.push("hide"),
    showFrame: () => did.push("show frame"),
  };
}

test("a pick closes the sheet, and its end opens it with the instance chosen", async () => {
  const { useCommentPick } = await picks();
  await import("@mokly/viewer");
  const did: string[] = [];
  const viewer = recorder(did);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      publicationId: "publication",
      detail: async () => family,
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

test("Cancel ends the pick, which opens the sheet with no part", async () => {
  const { useCommentPick } = await picks();
  const did: string[] = [];
  const viewer = recorder(did);
  const { result } = renderHook(() =>
    useCommentPick({
      handle: () => viewer,
      publicationId: "publication",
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
