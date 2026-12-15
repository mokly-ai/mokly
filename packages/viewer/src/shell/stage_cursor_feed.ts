/**
 * What the layer of other readers' pointers reads from the stage that it
 * stands on: the stage's layout and the frames that take part, with each
 * frame's own scroll. The stage tells the feed of each change of its view,
 * its size and its frames' reports, and the layer draws again.
 */

import type { CanvasCursorPlace } from "@mokly/ui/canvas-cursor";

import type { RemoteCursor } from "../host/presence.js";

import type { StageLayout } from "./canvas_stage_geometry.js";
import type { ParticipatingArea } from "./canvas_stage_pointer.js";
import { remoteCursorPlaces } from "./remote_cursor_places.js";

/** The stage that the feed reads while it shows. */
export interface StageCursorSource {
  layout(): StageLayout | undefined;
  participating(layout: StageLayout): readonly ParticipatingArea[];
}

export class StageCursorFeed {
  private readonly listeners = new Set<() => void>();
  private revision = 0;
  private source: StageCursorSource | undefined;

  /** Read the stage while it shows; the returned call detaches it. */
  attach(source: StageCursorSource): () => void {
    this.source = source;
    this.changed();
    return () => {
      if (this.source !== source) return;
      this.source = undefined;
      this.changed();
    };
  }

  changed = (): void => {
    this.revision += 1;
    for (const listener of this.listeners) listener();
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  snapshot = (): number => this.revision;

  /** Where the stage draws each pointer, as it stands now. */
  places(cursors: readonly RemoteCursor[]): CanvasCursorPlace[] {
    const source = this.source;
    const layout = cursors.length > 0 ? source?.layout() : undefined;
    if (!source || !layout) return [];
    return remoteCursorPlaces(cursors, layout, source.participating(layout));
  }
}
