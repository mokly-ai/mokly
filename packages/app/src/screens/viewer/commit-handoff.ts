import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Project } from "../../api/types";
import type { DraftGuard } from "../../viewer/comments/discard";
import type { ViewerEntry } from "../../viewer/entry";
import { shownRef } from "../../viewer/entry-parts";
import { useViewLatest } from "../../viewer/latest";
import type { LatestOffer } from "../../viewer/latest";
import type { PressedOffer } from "../../viewer/pressed-offer";
import { stageCommit } from "../../viewer/stage-commit";
import type { StageView } from "../../viewer/stage-view";

import type { useScreenEntry } from "./screen-entry";
import type { StageSourceScope } from "./stage-source";

interface CommitChange {
  key: string;
  installed: string | undefined;
  /** The installed branch, when the change can open another branch. */
  branch?: string;
  requested: string;
  previous: ViewerEntry | undefined;
  restore: () => void;
}

/** The branch that the project chose for an entry of its address. */
function branchOf(entry: ViewerEntry): string | undefined {
  const ref = shownRef(undefined, entry);
  return ref?.kind === "branch" ? ref.name : undefined;
}

/** Whether an entry shows the commit, and the branch, that a change leaves. */
function showsInstalled(change: CommitChange, entry: ViewerEntry): boolean {
  const branch = branchOf(entry);
  return (
    stageCommit(entry, undefined) === change.installed &&
    (change.branch === undefined ||
      branch === undefined ||
      branch === change.branch)
  );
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
    ofProject = false,
  ) => {
    const installed = entry && stageCommit(entry, undefined);
    if (!entry || !requested) return;
    // Another branch of the project can show the same commit, and the live
    // screens of an agent branch have none.
    if (!ofProject && (!installed || installed === requested)) return;
    const branch = ofProject ? branchOf(entry) : undefined;
    const change = { key, installed, branch, requested, previous, restore };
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
    if (held.current && !showsInstalled(held.current, entry)) finish();
  };
  const pending = shown?.key === key;
  const unchanged = useCallback(
    (entry: ViewerEntry | undefined) => {
      const change = held.current;
      // An agent branch refreshes its own stage while a press at a project
      // address reads. That press checks its answer itself.
      if (
        entry &&
        change &&
        change.branch === undefined &&
        change.previous !== entry &&
        showsInstalled(change, entry)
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
  const show = (
    sha: string | undefined,
    load: () => void,
    ofProject?: boolean,
  ) =>
    guard.inPlace(leaveSnapshot)(() => {
      const { resolved, restore } = screen;
      change.begin(input.installed, sha, resolved, restore, ofProject);
      load();
    });
  const open = ({ sha, project: checked }: PressedOffer) => {
    const kept = (stands: boolean) => {
      cancel();
      checked?.kept(stands);
    };
    const offer = checked ? { sha, project: { ...checked, kept } } : { sha };
    show(sha, () => screen.reload(offer), checked !== undefined)();
  };
  const latest = useViewLatest(
    project,
    shown.entry,
    {
      ref: shown.publicationRef,
      commit,
      ofProject: screen.ofProject,
      ...screen.sandboxes,
    },
    { follow: guard.follow, reload: open },
    screen.noticed,
  );
  useLayoutEffect(
    () => unchanged(screen.resolved),
    [screen.resolved, unchanged],
  );
  const own: LatestOffer | undefined = screen.onLatest && {
    state: "ready",
    open: show(screen.latestCommit, screen.onLatest),
  };
  // At a project address over an agent branch, `latest` offers only another
  // branch, which the address shows before a newer commit of the agent branch.
  const [first, second] = screen.ofProject
    ? [latest.offer, own]
    : [own, latest.offer];
  return { ...latest, offer: change.offer ?? first ?? second };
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
