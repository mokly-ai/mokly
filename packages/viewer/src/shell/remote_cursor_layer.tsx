/**
 * The pointers of the other readers over the stage. This container reads
 * the host's pointers and the stage through its feed, and
 * `@mokly/ui/canvas-cursor` draws them, each with its tag on the side that
 * the stage has room for.
 */

import { useSyncExternalStore } from "react";

import { CanvasCursors } from "@mokly/ui/canvas-cursor";

import { useRemoteCursors } from "./remote_presence.js";
import type { StageCursorFeed } from "./stage_cursor_feed.js";

export function RemoteCursorLayer({ feed }: { feed: StageCursorFeed }) {
  const cursors = useRemoteCursors();
  useSyncExternalStore(feed.subscribe, feed.snapshot, feed.snapshot);
  return <CanvasCursors cursors={feed.places(cursors)} />;
}
