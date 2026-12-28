import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { ViewerSourceChange, ViewerSourceSnapshot } from "@mokly/viewer";

import type { PublicationRef } from "../../data/publications";
import type { ViewerEntry } from "../../viewer/entry";

export interface StageSourceScope {
  entry: ViewerEntry;
  publicationRef: PublicationRef | undefined;
}

/** The branch and the publication of stored screens. */
function storedScreens({ entry, publicationRef }: StageSourceScope) {
  const stage = entry.kind === "agent-branch" ? entry.stage : entry;
  return stage.kind === "publication" && publicationRef?.kind === "branch"
    ? { branch: publicationRef.name, id: stage.publication.id }
    : undefined;
}

/** Whether two scopes show one publication under two branches. */
function sharesPublication(one: StageSourceScope, other: StageSourceScope) {
  const [first, second] = [storedScreens(one), storedScreens(other)];
  return (
    first !== undefined &&
    first.id === second?.id &&
    first.branch !== second.branch
  );
}

export interface StageInstallation {
  snapshot: ViewerSourceSnapshot;
  scope: StageSourceScope;
}

interface StageSourceOwner {
  key: string;
  scopes: WeakMap<object, StageSourceScope>;
  installed?: StageInstallation;
}

export interface SourceHandoff {
  installed: (entry: ViewerEntry) => void;
  cancel: () => boolean;
}

/**
 * Keep the commit and reference of the installed source, not of a candidate.
 * The package echoes the tag of that source even after the request changes.
 * A project address can choose another branch that has the same publication.
 * The package then installs no other source, so that branch takes over the
 * installed one.
 */
export function useStageSource(
  key: string,
  scope: StageSourceScope,
  handoff?: SourceHandoff,
) {
  const owner = useMemo<StageSourceOwner>(
    () => ({ key, scopes: new WeakMap() }),
    [key],
  );
  const active = useRef(owner);
  active.current = owner;
  const events = useRef(handoff);
  events.current = handoff;
  const [answer, setAnswer] = useState<{
    owner: StageSourceOwner;
    installed?: StageInstallation;
    failed?: boolean;
  }>();
  owner.scopes.set(scope, scope);
  const onSourceChange = useCallback(
    (event: ViewerSourceChange) => {
      if (active.current !== owner) return;
      if (event.kind === "failed") {
        if (events.current?.cancel()) return;
        if (!event.retained) {
          owner.installed = undefined;
          setAnswer({ owner, failed: true });
        }
        return;
      }
      const { snapshot } = event;
      const shown = snapshot.tag && owner.scopes.get(snapshot.tag);
      if (!shown) return;
      const installed = { snapshot, scope: shown };
      owner.installed = installed;
      setAnswer({ owner, installed });
      events.current?.installed(shown.entry);
    },
    [owner],
  );
  useLayoutEffect(() => {
    const held = owner.installed;
    if (!held || !sharesPublication(held.scope, scope)) return;
    const { snapshot } = held;
    if (snapshot.tag) owner.scopes.set(snapshot.tag, scope);
    const installed = { snapshot, scope };
    owner.installed = installed;
    setAnswer({ owner, installed });
    events.current?.installed(scope.entry);
  }, [owner, scope]);
  const clear = useCallback(() => {
    if (active.current !== owner || !owner.installed) return;
    owner.installed = undefined;
    setAnswer({ owner });
  }, [owner]);
  const owns = useCallback(
    (snapshot: ViewerSourceSnapshot) =>
      active.current === owner && owner.installed?.snapshot === snapshot,
    [owner],
  );
  return {
    tag: scope,
    onSourceChange,
    clear,
    owns,
    installed: answer?.owner === owner ? answer.installed : undefined,
    failed: answer?.owner === owner && answer.failed === true,
  };
}
