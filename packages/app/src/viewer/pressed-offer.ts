import { useCallback, useRef } from "react";

import type { ViewerEntry } from "./entry";
import { shownRef } from "./entry-parts";
import { stageCommit } from "./stage-commit";

/** The offer of View latest that the reader pressed, at an address that stays. */
export interface PressedOffer {
  /** The offered commit. */
  sha: string;
  /**
   * What a project address checks of the press, because the project can choose
   * another branch or commit after the offer.
   */
  project?: {
    /** The offered branch. */
    branch: string;
    /**
     * The screens stay: the project shows something else now, or its read
     * failed and the offer `stands`.
     */
    kept: (stands: boolean) => void;
  };
}

/**
 * Whether the project now shows what the offer named: its branch and its
 * commit. The live screens of an agent branch have no commit, so its branch
 * alone answers for them.
 */
function showsOffer(entry: ViewerEntry, sha: string, branch: string): boolean {
  const ref = shownRef(undefined, entry);
  if (ref?.kind !== "branch" || ref.name !== branch) return false;
  if (entry.kind === "agent-branch" && entry.stage.kind === "live") return true;
  return stageCommit(entry, undefined) === sha;
}

interface Press {
  /** The address that the press reads again. */
  key: string;
  offer: Required<PressedOffer>;
  /** The entry on the stage, which stays when the project shows another. */
  entry: ViewerEntry;
}

/**
 * The reads of a project address that a press on View latest starts. `press`
 * notes the offer before the read, and `opened` wraps the read: it answers with
 * the entry that the offer named, or else with the entry on the stage.
 */
export function usePressedOffer() {
  const next = useRef<Press>(undefined);
  const newest = useRef<Press>(undefined);
  const press = useCallback((value: Press) => {
    next.current = value;
    newest.current = value;
  }, []);
  const opened = useCallback(
    async (
      key: string,
      load: () => Promise<ViewerEntry>,
    ): Promise<ViewerEntry> => {
      const pressed = next.current;
      next.current = undefined;
      if (pressed?.key !== key) return load();
      const { offer, entry } = pressed;
      const { sha, project } = offer;
      const answer = await load().catch(() => undefined);
      if (answer && showsOffer(answer, sha, project.branch)) return answer;
      // A later press owns the offer and the change that waits for its screens.
      if (newest.current === pressed) project.kept(answer === undefined);
      return entry;
    },
    [],
  );
  return { press, opened };
}
