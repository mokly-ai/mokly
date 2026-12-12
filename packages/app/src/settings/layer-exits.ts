import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { dashboardPath } from "../navigation/paths";

import { useBackGuard } from "./back-guard";
import type { Drafts } from "./drafts";

/**
 * How the reader asked to leave: a back gesture the browser is already making,
 * or an on-screen affordance that names where it goes.
 */
export type Exit =
  | { kind: "gesture" }
  | { kind: "go"; href: string; replace: boolean }
  | { kind: "do"; go: () => void };

/** The full-screen layer's ways out, and the question they ask first. */
export interface LayerExits {
  /** The way out the reader is being asked about, if any. */
  confirming: Exit | undefined;
  /** Keep the draft and the layer: the question is answered no. */
  stay: () => void;
  /** Take a way out without asking, forgetting what was unsaved. */
  leave: (exit: Exit) => void;
  /** Take a way out once the reader has answered about unsaved work. */
  ask: (exit: Exit) => void;
  /** Replace the layer with an address, once the reader has answered. */
  guard: (target: string) => void;
  close: () => void;
  leaveTo: (href: string) => void;
  leaveBy: (go: () => void) => void;
  leaveConfirmed: (href: string) => void;
}

/**
 * Every way out of the full-screen layer. The back guard answers the device's
 * back gesture while the layer is shown on a compact surface, and every other
 * way out asks the same question about unsaved work first.
 */
export function useLayerExits(compact: boolean, drafts: Drafts): LayerExits {
  const router = useRouter();
  const [confirming, setConfirming] = useState<Exit | undefined>(undefined);
  const asking = useRef(false);
  asking.current = confirming !== undefined;

  const gesture = useBackGuard({
    armed: compact,
    drafts,
    isAsking: () => asking.current,
    onBlocked: () => setConfirming({ kind: "gesture" }),
  });

  // A deliberate exit is never interrogated again, and a gesture is finished by
  // letting the gesture itself through, so the device's back button lands where
  // the browser was already going rather than somewhere this screen chose.
  const leave = useCallback(
    (exit: Exit) => {
      drafts.clear();
      setConfirming(undefined);
      if (exit.kind === "gesture") {
        gesture.release();
        return;
      }
      if (exit.kind === "do") {
        exit.go();
        return;
      }
      if (exit.replace) router.replace(exit.href);
      else router.push(exit.href);
    },
    [gesture, drafts, router],
  );

  /** Every way out of a pane asks the same question first. */
  const ask = useCallback(
    (exit: Exit) => {
      if (drafts.isDirty()) {
        setConfirming(exit);
        return;
      }
      leave(exit);
    },
    [drafts, leave],
  );

  const guard = useCallback(
    (target: string) => ask({ kind: "go", href: target, replace: true }),
    [ask],
  );
  const close = useCallback(() => guard(dashboardPath), [guard]);
  const leaveTo = useCallback(
    (href: string) => ask({ kind: "go", href, replace: false }),
    [ask],
  );
  const leaveBy = useCallback(
    (go: () => void) => ask({ kind: "do", go }),
    [ask],
  );
  const leaveConfirmed = useCallback(
    (href: string) => leave({ kind: "go", href, replace: true }),
    [leave],
  );
  const stay = useCallback(() => setConfirming(undefined), []);
  return {
    confirming,
    stay,
    leave,
    ask,
    guard,
    close,
    leaveTo,
    leaveBy,
    leaveConfirmed,
  };
}
