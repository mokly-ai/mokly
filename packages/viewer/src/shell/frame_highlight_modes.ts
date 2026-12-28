/**
 * The frame mode of the highlight that shows, under the highlight rule of
 * the selection contract. While the Browse tab shows, or a host tab of an
 * entry without Inspect, every highlight only draws its masks and its labels:
 * its frames stay in mode `off`, so the page keeps its clicks and its links,
 * and hover and click report any component.
 * In Inspect, Highlight components gives its frames mode `pick`, and a
 * host's instance highlight mode `highlight`. A change of the tab gives the
 * frames of the highlight that shows their new mode. A host pick keeps mode
 * `pick` in every tab, so it never passes here. `FrameModes` sends each mode.
 */

import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import type { FrameMode, FrameModes } from "./frame_modes.js";
import type { ShellFrameSession } from "./frame_registry.js";

/** The mode that a highlight gives its frames outside the Browse tab. */
export type HighlightFrameMode = "highlight" | "pick";

interface PresentedHighlight {
  /** The keys that each frame of the highlight shows. */
  frames: ReadonlyMap<ShellFrameSession, readonly string[]>;
  mode: HighlightFrameMode;
}

/** The frame modes of the highlights of one shell root. */
export class ShellHighlightModes {
  private browse = false;
  private shown: ShellInspectionClaim | undefined;
  private readonly presented = new WeakMap<
    ShellInspectionClaim,
    PresentedHighlight
  >();

  /** `current` tells whether a claim owns the frames, or takes them back. */
  constructor(
    private readonly current: (claim: ShellInspectionClaim) => boolean,
    private readonly modes: FrameModes,
  ) {}

  /**
   * Give each frame of the highlight of `claim` its keys in the mode of the
   * shown tab, and keep them, so that a change of the tab gives them again.
   * Every other frame leaves its mode first. `check` throws when the
   * operation is obsolete.
   */
  present(
    claim: ShellInspectionClaim,
    frames: ReadonlyMap<ShellFrameSession, readonly string[]>,
    mode: HighlightFrameMode,
    check: () => void,
  ): Promise<void> {
    const highlight = { frames, mode };
    return this.modes.change({
      modes: () => this.frameModes(highlight),
      check,
      onCleared: () => {
        this.presented.set(claim, highlight);
        this.shown = claim;
      },
    });
  }

  /** The frames of the highlight of `claim`, with the keys of each. */
  framesOf(claim: ShellInspectionClaim): PresentedHighlight["frames"] {
    return this.presented.get(claim)?.frames ?? new Map();
  }

  /**
   * Give the frames the modes of the earlier highlight of `claim` again. A
   * highlight that gave no mode, as an element highlight, leaves each `off`.
   * A frame that `holds` denies left, and gets none. A change of the tab
   * meanwhile asks again, so that an answer for the old tab decides nothing.
   */
  async restore(
    claim: ShellInspectionClaim,
    check: () => void,
    holds: (session: ShellFrameSession) => boolean,
  ): Promise<void> {
    const highlight = this.presented.get(claim);
    const { browse } = this;
    try {
      await this.modes.change({
        modes: () =>
          new Map(
            highlight
              ? [...this.frameModes(highlight)].filter(([at]) => holds(at))
              : [],
          ),
        check,
        onCleared: () => {
          this.shown = claim;
        },
        restores: true,
      });
    } catch (error) {
      check();
      if (browse === this.browse) throw error;
    }
    if (browse !== this.browse) await this.restore(claim, check, holds);
  }

  /**
   * Hear whether the canvas follows the Browse tab's rules. A change gives
   * the frames of the highlight that shows the mode of the new tab.
   */
  showBrowse(shown: boolean): void {
    if (this.browse === shown) return;
    this.browse = shown;
    const claim = this.shown;
    const highlight = claim && this.presented.get(claim);
    if (!highlight || !this.current(claim)) return;
    for (const [session, mode] of this.frameModes(highlight))
      if (session.mounted)
        void this.modes
          .send(session, session.mounted, mode)
          .catch(() => undefined);
  }

  private frameModes({
    frames,
    mode,
  }: PresentedHighlight): ReadonlyMap<ShellFrameSession, FrameMode> {
    return new Map(
      [...frames].map(([session, keys]) => [
        session,
        this.browse ? { keys: [], mode: "off" } : { keys, mode },
      ]),
    );
  }
}
