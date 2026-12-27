import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Project } from "../../api/types";
import type { DraftGuard } from "../../viewer/comments/discard";
import type { ViewerEntry } from "../../viewer/entry";
import { useViewLatest } from "../../viewer/latest";
import type { LatestOffer } from "../../viewer/latest";
import { stageCommit } from "../../viewer/stage-commit";
import type { StageView } from "../../viewer/stage-view";

import type { useScreenEntry } from "./screen-entry";
import type { StageSourceScope } from "./stage-source";

interface CommitChange {
  key: string;
  installed: string;
  requested: string;
  previous: ViewerEntry | undefined;
  restore: () => void;
}

/** One in-place commit change, until its screens install or the reader moves. */
export function useCommitHandoff(key: string) {
  const activeKey = useRef(key);
  activeKey.current = key;
  const held = useRef<CommitChange>(undefined);
  const [shown, setShown] = useState<CommitChange>();
  useLayoutEffect(() => {
    if (held.current && held.current.key !== key) {
      held.current = undefined;
      setShown(undefined);
    }
  }, [key]);
  const begin = (
    entry: ViewerEntry | undefined,
    requested: string | undefined,
    previous: ViewerEntry | undefined,
    restore: () => void,
  ) => {
    const installed = entry && stageCommit(entry, undefined);
    if (!requested || !installed || installed === requested) return;
    const change = { key, installed, requested, previous, restore };
    held.current = change;
    setShown(change);
  };
  const finish = useCallback(() => {
    const change = held.current;
    if (!change || change.key !== key || key !== activeKey.current) return;
    held.current = undefined;
    setShown(undefined);
    return change;
  }, [key]);
  const cancel = useCallback(() => {
    const change = finish();
    change?.restore();
    return change !== undefined;
  }, [finish]);
  const installed = (entry: ViewerEntry) => {
    // Live screens of an agent branch have no commit, and end the change too.
    if (stageCommit(entry, undefined) !== held.current?.installed) finish();
  };
  const pending = shown?.key === key;
  const unchanged = useCallback(
    (entry: ViewerEntry | undefined) => {
      const change = held.current;
      if (
        entry &&
        change &&
        change.previous !== entry &&
        stageCommit(entry, undefined) === change.installed
      )
        finish();
    },
    [finish],
  );
  const offer: LatestOffer | undefined = pending
    ? { sha: shown.requested.slice(0, 7), state: "waiting" }
    : undefined;
  return { begin, cancel, installed, pending, offer, unchanged };
}

/** Base the offer on the screens in view while the address resolves again. */
export function useStageLatest(input: {
  project: Project;
  screen: ReturnType<typeof useScreenEntry>;
  shown: StageSourceScope;
  installed: ViewerEntry | undefined;
  change: ReturnType<typeof useCommitHandoff>;
  guard: DraftGuard;
  commit?: string;
  selectedScreen?: string;
  leaveSnapshot: () => void;
}) {
  const { project, screen, shown, change, guard, commit, leaveSnapshot } =
    input;
  const { selectedScreen } = input;
  const fromScreen = useRef(selectedScreen);
  const { cancel, unchanged } = change;
  useLayoutEffect(() => {
    if (fromScreen.current === selectedScreen) return;
    fromScreen.current = selectedScreen;
    cancel();
  }, [selectedScreen, cancel]);
  const show = (sha: string | undefined, load: () => void) =>
    guard.inPlace(leaveSnapshot)(() => {
      change.begin(input.installed, sha, screen.resolved, screen.restore);
      load();
    });
  const latest = useViewLatest(
    project,
    shown.entry,
    {
      ref: shown.publicationRef,
      commit,
      ofProject: screen.ofProject,
      ...screen.sandboxes,
    },
    { follow: guard.follow, reload: (sha) => show(sha, screen.reload)() },
    screen.noticed,
  );
  useLayoutEffect(
    () => unchanged(screen.resolved),
    [screen.resolved, unchanged],
  );
  const offer =
    change.offer ??
    (screen.onLatest
      ? {
          state: "ready" as const,
          open: show(screen.latestCommit, screen.onLatest),
        }
      : latest.offer);
  return { ...latest, offer };
}

/** A failed candidate leaves the installed stage available. */
export function useHandoffStage(
  view: StageView,
  { pending, cancel }: ReturnType<typeof useCommitHandoff>,
): StageView {
  const refused =
    pending && view.status !== "ready" && view.status !== "loading";
  useLayoutEffect(() => {
    if (refused) cancel();
  }, [refused, cancel]);
  return refused ? { ...view, status: "loading" } : view;
}
