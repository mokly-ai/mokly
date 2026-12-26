/**
 * The frame mode of the highlight that shows, under the highlight rule of
 * the selection contract. While the Browse tab shows, or a host tab of an
 * entry without Inspect, every highlight only draws its masks and its labels:
 * its frames stay in mode `off`, so the page keeps its clicks and its links,
 * and hover and click report any component.
 * In Inspect, Highlight components gives its frames mode `pick`, and a
 * host's instance highlight mode `highlight`. A change of the tab gives the
 * frames of the highlight that shows their new mode. A host pick keeps mode
 * `pick` in every tab, so it never passes here.
 */

import type { MountedFrame } from "@mokly/frame";

import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import type { ShellFrameSession } from "./frame_registry.js";

/** The mode that a highlight gives its frames outside the Browse tab. */
export type HighlightFrameMode = "highlight" | "pick";

/** One frame of a highlight: its mount and the keys that it highlights. */
export interface HighlightFrame {
  keys: readonly string[];
  mounted: MountedFrame;
}

interface ShownHighlight {
  claim: ShellInspectionClaim;
  frames: ReadonlyMap<ShellFrameSession, readonly string[]>;
  mode: HighlightFrameMode;
}

/** The frame modes of the highlights of one shell root. */
export class ShellHighlightModes {
  private browse = false;
  private shown: ShownHighlight | undefined;

  /** `current` tells whether a claim still owns the frames' presentation. */
  constructor(
    private readonly current: (claim: ShellInspectionClaim) => boolean,
  ) {}

  /**
   * Give each frame of the highlight of `claim` its keys in the mode of the
   * shown tab, and keep them, so that a change of the tab gives them again.
   */
  present(
    claim: ShellInspectionClaim,
    frames: ReadonlyMap<ShellFrameSession, HighlightFrame>,
    mode: HighlightFrameMode,
  ): Promise<void> {
    const keys = [...frames].map(
      ([session, frame]) => [session, frame.keys] as const,
    );
    this.shown = { claim, frames: new Map(keys), mode };
    return Promise.all(
      [...frames.values()].map(({ keys, mounted }) =>
        this.give(mounted, keys, mode),
      ),
    ).then(() => undefined);
  }

  /**
   * Hear whether the canvas follows the Browse tab's rules. A change gives
   * the frames of the highlight that shows the mode of the new tab.
   */
  showBrowse(shown: boolean): void {
    if (this.browse === shown) return;
    this.browse = shown;
    const highlight = this.shown;
    if (!highlight || !this.current(highlight.claim)) return;
    for (const [session, keys] of highlight.frames)
      ignoreFrameOperation(() =>
        session.mounted
          ? this.give(session.mounted, keys, highlight.mode)
          : undefined,
      );
  }

  private give(
    mounted: MountedFrame,
    keys: readonly string[],
    mode: HighlightFrameMode,
  ): Promise<void> {
    return this.browse
      ? mounted.highlight([], "off")
      : mounted.highlight(keys, mode);
  }
}

/**
 * Run a frame operation whose failure changes nothing, such as one on a
 * frame whose document a later load replaced.
 */
export function ignoreFrameOperation(
  operation: () => Promise<void> | undefined,
): void {
  try {
    void operation()?.catch(() => undefined);
  } catch {
    return;
  }
}
