import { useCallback, useMemo, useRef, useState } from "react";

import type { ViewerSourceChange, ViewerSourceSnapshot } from "@mokly/viewer";

import type { PublicationRef } from "../../data/publications";
import type { ViewerEntry } from "../../viewer/entry";

export interface StageSourceScope {
  entry: ViewerEntry;
  publicationRef: PublicationRef | undefined;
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
