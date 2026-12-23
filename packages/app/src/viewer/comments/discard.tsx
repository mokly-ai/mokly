import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useStartOpen } from "../agent/start-open";
import type { PanelOwner } from "../panel-owner";

import { DiscardQuestion } from "./composer";
import type { Drafts } from "./content";

/**
 * The guard of the viewer's changes of the screen and of the publication
 * while a comment's draft is unsent. The viewer screen makes it first, so
 * each way that changes the screen or the publication holds its change
 * through it, and the comments give it the question once they mount.
 */
export interface DraftGuard {
  /** Make `change` at once, or after the reader discards the draft. */
  hold: (change: () => void) => void;
  /**
   * A write of the viewer's address that the guard holds when it shows
   * another screen than `screen`.
   */
  screenGo: <Next extends { selection: { screen?: string } }>(
    go: (next: Next, push: boolean) => void,
    screen: string | undefined,
  ) => (next: Next, push: boolean) => void;
  /** Select another screen, which the guard holds as `screenGo` does. */
  screenSelect: (
    select: (screen?: string) => void,
    screen: string | undefined,
  ) => (next?: string) => void;
  /**
   * A change of the publication at the same address, such as View latest,
   * which first runs `before` and which the guard holds.
   */
  inPlace: (before: () => void) => (show: () => void) => () => void;
  /** Follow an address of the app, which the guard holds. */
  follow: (href: string) => void;
  /** Give the guard the comments' question, or nothing to make each change. */
  ask: (question: ((change: () => void) => void) | undefined) => void;
}

/** The viewer screen's one guard, which follows addresses with `router`. */
export function useDraftGuard(router: {
  push: (href: string) => void;
}): DraftGuard {
  const question = useRef<(change: () => void) => void>(undefined);
  return useMemo(() => {
    const hold = (change: () => void) => {
      const asking = question.current;
      if (asking === undefined) change();
      else asking(change);
    };
    return {
      hold,
      screenGo<Next extends { selection: { screen?: string } }>(
        go: (next: Next, push: boolean) => void,
        screen: string | undefined,
      ) {
        return (next: Next, push: boolean) => {
          if (next.selection.screen === screen) go(next, push);
          else hold(() => go(next, push));
        };
      },
      screenSelect: (select, screen) => (next) => {
        if (next === screen) select(next);
        else hold(() => select(next));
      },
      inPlace: (before) => (show) => () =>
        hold(() => {
          before();
          show();
        }),
      follow: (href) => hold(() => router.push(href)),
      ask: (next) => {
        question.current = next;
      },
    };
  }, [router]);
}

/**
 * The question before a change of the screen or of the publication while a
 * draft is unsent: "Discard this draft?" above the composer, with the
 * Comments tab current and, on a phone, its sheet open. Keep writing keeps
 * the draft, the screen and the publication. Discard drops the drafts and
 * makes the change.
 */
export function useDiscardQuestion(input: {
  guard: DraftGuard;
  drafts: Drafts;
  panel: PanelOwner;
  clearPick: () => void;
}): {
  above: ReactNode;
  named: string | undefined;
  onContentMounted: (mounted: boolean) => void;
} {
  const { guard, drafts, clearPick } = input;
  const [asking, setAsking] = useState<{ change: () => void }>();
  const asker = useStartOpen({
    tab: "comments",
    branch: "discard",
    panel: input.panel,
  });
  const ask = asker.request;
  const { unsent } = drafts;
  useEffect(() => {
    guard.ask(
      unsent
        ? (change) => {
            setAsking({ change });
            ask("discard");
          }
        : undefined,
    );
    return () => guard.ask(undefined);
  }, [guard, unsent, ask]);
  const discard = useCallback(() => {
    if (asking === undefined) return;
    drafts.clear();
    clearPick();
    setAsking(undefined);
    asking.change();
  }, [asking, drafts, clearPick]);
  return {
    above:
      asking === undefined ? undefined : (
        <DiscardQuestion
          onKeep={() => setAsking(undefined)}
          onDiscard={discard}
        />
      ),
    named: asker.named,
    onContentMounted: asker.onContentMounted,
  };
}
