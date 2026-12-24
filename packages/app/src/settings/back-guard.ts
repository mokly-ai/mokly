import { useEffect, useLayoutEffect, useRef } from "react";

import { gateTraversal } from "../navigation/traversal";

import type { Drafts } from "./drafts";
import { gestureHome, guardSurface, judgeGesture } from "./gestures";
import type { SurfaceGuard } from "./gestures";

/** What the guard asks of drafts: whether any would be lost, and when that changes. */
export type HeldDrafts = Pick<Drafts, "isDirty" | "watch">;

/** What a surface tells the guard about the drafts it is holding. */
export interface BackGuardSurface {
  /** Whether the surface is on screen; only one that is answers a gesture. */
  armed: boolean;
  /** The drafts the surface's panes are holding. */
  drafts: HeldDrafts;
  /**
   * Whether the address `at` still shows the drafts of the address `home`,
   * so that a gesture between the two costs the reader nothing.
   */
  keeps?: (at: string, home: string) => boolean;
  /** Whether the reader is already being asked what a gesture should mean. */
  isAsking: () => boolean;
  /** Ask the reader what the gesture should mean. */
  onBlocked: () => void;
}

/** What the surface can do once the reader has answered. */
export interface BackGuardHandle {
  /** Let the gesture the guard held back finish, unchanged. */
  release: () => void;
}

/** Whether this surface has anything a gesture would take from the reader. */
function holding(surface: BackGuardSurface): boolean {
  return surface.isAsking() || surface.drafts.isDirty();
}

/**
 * A draft has to survive every way out of the surface holding it, and those
 * ways fall into two kinds.
 *
 * Exits the application can intercept are the ones that stay inside this
 * document: the browser's back and forward gestures over history entries the
 * running application created. Those reach `popstate`, and the guard answers
 * them with the product's own confirmation — it stops the router, puts the
 * reader back where the gesture started, and asks.
 *
 * Exits only the browser can intercept are the ones that leave this document:
 * back to a page loaded before it, a reload, a typed address, a closed tab.
 * No event in the page can stop those, so the browser's own prompt has to
 * cover them, which is what `beforeunload` is for. It is in place for exactly
 * as long as a draft exists and gone the moment there is none, so a reader
 * with nothing to lose is never asked.
 *
 * Both halves are needed: a surface opened from a bookmark or a shared link is
 * the first document in its own history, and every way out of it is the second
 * kind. The stack stays exactly as deep as the reader's own steps made it:
 * this dialog and the viewer's panels each push one entry when they open and
 * undo it when they close, and everything else — a pane switch, a corrected
 * value, a move between panels — replaces. `docs/protocol/cloud/web-product-shell.md` holds
 * the table.
 *
 * The guard is in place for exactly as long as the surface is on screen. An
 * exit the reader chose is carried by the gesture it completes, not by taking
 * the guard down, so an exit that turns out to leave the surface still showing
 * — one settings address behind another — cannot leave the next draft
 * undefended.
 */
export function useBackGuard(surface: BackGuardSurface): BackGuardHandle {
  const latest = useRef(surface);
  const here = useRef("");
  const guard = useRef<SurfaceGuard | undefined>(undefined);
  guard.current ??= guardSurface({
    home: () => here.current,
    keeps: (at) => latest.current.keeps?.(at, here.current) === true,
    holds: () => holding(latest.current),
    ask: () => latest.current.onBlocked(),
  });

  useLayoutEffect(() => {
    latest.current = surface;
    // Where the surface is displayed, which is where a held gesture is undone
    // to. It follows the address only while there is nothing to hold: once the
    // reader has something to lose, the address may move under a gesture this
    // guard is about to undo, and following it there would lose the way back.
    if (typeof window === "undefined") return;
    const at = window.location.href;
    const home = here.current;
    const moved = home !== "" && surface.keeps?.(at, home) !== true;
    if (moved && holding(surface)) return;
    here.current = at;
    position = entryPosition();
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    guard.current?.showing(surface.armed);
    return () => guard.current?.showing(false);
  }, [surface.armed]);

  useUnloadPrompt(surface.armed, surface.drafts);

  const handle = useRef<BackGuardHandle>({
    release: () => {
      guard.current?.release();
      if (typeof window === "undefined") return;
      if (forward) window.history.forward();
      else window.history.back();
    },
  });
  return handle.current;
}

/** The drafts of each surface on screen, which the browser's prompt covers. */
const prompted = new Set<HeldDrafts>();

function applyUnloadPrompt(): void {
  const dirty = [...prompted].some((drafts) => drafts.isDirty());
  window.onbeforeunload = dirty ? holdUnload : null;
}

function holdUnload(event: BeforeUnloadEvent): string {
  event.preventDefault();
  // Browsers show their own wording; the returned value is only the signal.
  event.returnValue = "";
  return "";
}

/**
 * The browser's prompt, in place for exactly as long as a draft exists. It is
 * assigned rather than added as a listener so the page can be asked whether a
 * guard is present, which is the only part of a native prompt a test can see.
 */
function useUnloadPrompt(armed: boolean, drafts: HeldDrafts): void {
  useEffect(() => {
    if (!armed || typeof window === "undefined") return;
    prompted.add(drafts);
    applyUnloadPrompt();
    const stop = drafts.watch(applyUnloadPrompt);
    return () => {
      stop();
      prompted.delete(drafts);
      applyUnloadPrompt();
    };
  }, [armed, drafts]);
}

// A browser is free to fold two gestures made in one breath into a single
// traversal, and the move back that answers them can be folded away with them.
// The surface's own address is the only thing worth trusting, so the restore
// keeps asking for one more step towards it until the reader is there. Each
// step that lands somewhere else raises a gesture of its own, which is judged
// and corrected the same way, so the correction renews itself for as long as
// the surface is still holding something; it stops as soon as the address is
// the surface's own, or as soon as there is nothing left to hold.
const settleDelayMs = 60;
const settleAttempts = 8;

// Where the surface stands in the history, and whether the held gesture went
// forward from there. A browser without the Navigation API gives no place, so
// each gesture reads as a step back there.
let position: number | undefined;
let forward = false;

function entryPosition(): number | undefined {
  const { navigation } = window as {
    navigation?: { currentEntry?: { index: number } | null };
  };
  return navigation?.currentEntry?.index;
}

function steppedForward(): boolean {
  const now = entryPosition();
  return now !== undefined && position !== undefined && now > position;
}

function restore(attemptsLeft: number) {
  const home = gestureHome();
  if (home === undefined || window.location.href === home) return;
  if (steppedForward()) window.history.back();
  else window.history.forward();
  if (attemptsLeft <= 0) return;
  window.setTimeout(() => restore(attemptsLeft - 1), settleDelayMs);
}

/**
 * The guard is the first gate of the one listener that runs before the
 * router, so it judges every gesture before the router can reset the screen
 * under the reader.
 */
function onPopState(): boolean {
  const verdict = judgeGesture(window.location.href);
  if (!verdict.stop) return false;
  if (verdict.restore) {
    forward = steppedForward();
    restore(settleAttempts);
  }
  return true;
}

gateTraversal(onPopState);
