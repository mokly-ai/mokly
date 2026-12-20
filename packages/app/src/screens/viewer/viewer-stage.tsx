import { useMemo } from "react";

import { useReaderScheme } from "../../theme/scheme";
import { liveStageSlots } from "../../viewer/agent/live-stage";
import { useBuildFailed } from "../../viewer/agent/use-build-state";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewerPresence, ViewerSelection } from "../../viewer/host";
import { viewerHostKeys } from "../../viewer/host-keys";
import { ViewerHost } from "../../viewer/published";
import type { StageView } from "../../viewer/stage-view";

import { viewerSlots } from "./slots";
import type { SlotInput } from "./slots";
import type { ViewerCatalogue } from "./viewer-catalogue";

/**
 * The stage: the hosted viewer with the cloud's slots, or the card that the
 * stage's view draws in its place. The slots hold the bar's controls, the
 * Agent tab, and what an agent branch's stage adds: Live after the entry's
 * change status, or Build failed in its place while serve's newest rebuild
 * failed, and the cover over the start branch's dimmed screens. The cloud's
 * keys run the actions of the bar's controls and the Agent tab.
 */
export function ViewerStage({
  entry,
  view,
  catalogue,
  holdReady,
  selection,
  onSelectionChange,
  slots,
  agent,
  presence,
}: {
  entry: ViewerEntry;
  view: StageView;
  catalogue: ViewerCatalogue;
  holdReady: boolean;
  selection: ViewerSelection;
  onSelectionChange: (selection: ViewerSelection) => void;
  slots: SlotInput;
  agent: ViewerAgent;
  presence?: ViewerPresence;
}) {
  // The package draws its own chrome around the cloud's slots, so it takes
  // the scheme the app chrome is drawn in rather than resolving one of its own.
  const theme = useReaderScheme();
  const live = catalogue.hosted?.kind === "live" ? catalogue.hosted : undefined;
  const buildFailed = useBuildFailed(live?.origin, catalogue.liveRead);
  const { showTab } = agent;
  const { onPanel } = slots;
  // The pill offers the switcher once it names the reference.
  const switcher = slots.subject.label !== undefined;
  const hostKeys = useMemo(
    () => viewerHostKeys({ showAgent: showTab, switcher, onPanel }),
    [showTab, switcher, onPanel],
  );
  return (
    <ViewerHost
      selection={selection}
      onSelectionChange={onSelectionChange}
      theme={theme}
      catalogue={catalogue.hosted}
      status={view.status}
      holdReady={holdReady}
      stageMessage={view.message}
      slots={{
        ...viewerSlots(slots),
        agent: agent.hostTab,
        ...liveStageSlots(entry, buildFailed),
      }}
      panel={agent.panel}
      viewerRef={agent.viewerRef}
      hostKeys={hostKeys}
      presence={presence}
    />
  );
}
