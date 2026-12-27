import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { claimNavigation, newNavigation } from "../../navigation/navigation-id";
import { keepQueryKeys } from "../../navigation/query";
import { viewerPage } from "../../navigation/viewer-path";
import { useBackGuard } from "../../settings/back-guard";
import type { HeldDrafts } from "../../settings/back-guard";
import { useStartOpen } from "../agent/start-open";
import type { PanelOwner } from "../panel-owner";

import type { Drafts } from "./drafts";

/**
 * The guard of the viewer's changes of the screen and of the commit
 * while a comment's draft is unsent. The viewer screen makes it first, so
 * each way that changes the screen or the commit holds its change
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
    go: (next: Next, push: boolean, navigation?: string) => void,
    screen: string | undefined,
  ) => (next: Next, push: boolean, navigation?: string) => void;
  /** Select another screen, which the guard holds as `screenGo` does. */
  screenSelect: (
    select: (screen?: string) => void,
    screen: string | undefined,
  ) => (next?: string) => void;
  /**
   * A change of the commit at the same address, such as View latest,
   * which first runs `before` and which the guard holds.
   */
  inPlace: (before: () => void) => (show: () => void) => () => void;
  /**
   * Follow an address of the app, which the guard holds, as a navigation of
   * the reader's own or as the given one.
   */
  follow: (href: string, navigation?: string) => void;
  /** Give the guard the comments' question, or nothing to make each change. */
  ask: (question: ((change: () => void) => void) | undefined) => void;
  /** An unsent draft or a later navigation takes precedence over View latest. */
  cancelPending?: () => void;
}

/** The viewer screen's one guard, which follows addresses with `router`. */
export function useDraftGuard(
  router: { push: (href: string) => void },
  cancelPending?: () => void,
): DraftGuard {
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
        go: (next: Next, push: boolean, navigation?: string) => void,
        screen: string | undefined,
      ) {
        return (next: Next, push: boolean, navigation?: string) => {
          if (next.selection.screen === screen) go(next, push, navigation);
          else {
            cancelPending?.();
            hold(() => go(next, push, navigation));
          }
        };
      },
      screenSelect: (select, screen) => (next) => {
        if (next === screen) select(next);
        else {
          cancelPending?.();
          hold(() => select(next));
        }
      },
      inPlace: (before) => (show) => () =>
        hold(() => {
          before();
          show();
        }),
      follow: (href, navigation = newNavigation()) => {
        cancelPending?.();
        hold(() => {
          claimNavigation(href, navigation);
          router.push(href);
        });
      },
      ask: (next) => {
        question.current = next;
      },
      cancelPending,
    };
  }, [router, cancelPending]);
}

/** The query keys that name what the viewer shows. */
const namingKeys: ReadonlySet<string> = new Set([
  "branch",
  "commit",
  "catalogueScreen",
  "catalogueSnapshot",
]);

/** Whether two addresses name the same project, reference, commit and screen. */
export function sameStage(one: string, other: string): boolean {
  const named = (href: string) => {
    const { pathname, search } = new URL(href);
    const { path, query } = viewerPage(pathname, search);
    const keys = keepQueryKeys(query, namingKeys).split("&").sort();
    return path + "?" + keys.join("&");
  };
  return one === other || named(one) === named(other);
}

/** Whether a draft is unsent, as the guard of Back, Forward and reload asks. */
function useHeldDrafts(unsent: boolean): HeldDrafts {
  const now = useRef(unsent);
  now.current = unsent;
  const listeners = useRef(new Set<() => void>());
  useEffect(() => {
    for (const listener of listeners.current) listener();
  }, [unsent]);
  return useMemo(
    () => ({
      isDirty: () => now.current,
      watch: (listener) => {
        listeners.current.add(listener);
        return () => listeners.current.delete(listener);
      },
    }),
    [],
  );
}

/** The question while it waits for the reader, with its two answers. */
export interface AskedDiscard {
  onKeep: () => void;
  onDiscard: () => void;
}

/**
 * The question before a change of the screen or of the commit while a
 * draft is unsent, also by Back and Forward: "Discard this draft?" above the composer, with the
 * Comments tab current and, on a phone, its sheet open. Keep writing keeps
 * the draft, the screen and the commit. Discard drops the drafts and
 * makes the change. A reload and a typed address leave the page, so the
 * browser's own prompt covers them.
 */
export function useDiscardQuestion(input: {
  /** Whether the reader sees comments, and so can answer the question. */
  shown: boolean;
  guard: DraftGuard;
  drafts: Drafts;
  panel: PanelOwner;
  clearPick: () => void;
}): {
  asked: AskedDiscard | undefined;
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
  const unsent = input.shown && drafts.unsent;
  const question = useCallback(
    (change: () => void) => {
      setAsking({ change });
      ask("discard");
    },
    [ask],
  );
  const gesture = useBackGuard({
    armed: input.shown,
    drafts: useHeldDrafts(unsent),
    keeps: sameStage,
    isAsking: () => asking !== undefined,
    onBlocked: () => question(() => gesture.release()),
  });
  useEffect(() => {
    guard.ask(unsent ? question : undefined);
    return () => guard.ask(undefined);
  }, [guard, unsent, question]);
  const discard = useCallback(() => {
    if (asking === undefined) return;
    drafts.clear();
    clearPick();
    setAsking(undefined);
    asking.change();
  }, [asking, drafts, clearPick]);
  return {
    asked:
      asking === undefined
        ? undefined
        : { onKeep: () => setAsking(undefined), onDiscard: discard },
    named: asker.named,
    onContentMounted: asker.onContentMounted,
  };
}
