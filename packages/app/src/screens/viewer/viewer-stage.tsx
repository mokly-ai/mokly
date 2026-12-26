import { useCallback, useMemo } from "react";

import type { StageViewEvent } from "@mokly/viewer";

import { useReaderScheme } from "../../theme/scheme";
import { liveStageSlots } from "../../viewer/agent/live-stage";
import type { ViewerAgent } from "../../viewer/agent/use-viewer-agent";
import type { ViewerComments } from "../../viewer/comments/use-viewer-comments";
import type { ViewerEntry } from "../../viewer/entry";
import type {
  ViewerHostProps,
  ViewerPresence,
  ViewerSelection,
} from "../../viewer/host";
import { viewerHostKeys } from "../../viewer/host-keys";
import { ViewerHost } from "../../viewer/published";
import type { StageView } from "../../viewer/stage-view";

import { viewerSlots } from "./slots";
import type { SlotInput } from "./slots";
import type { ViewerCatalogue } from "./viewer-catalogue";

/**
 * The stage: the hosted viewer with the cloud's slots, or the card that the
 * stage's view draws in its place. The slots hold the bar's controls, the
 * Comments tab, the Agent tab, and what an agent branch's stage adds: the
 * cover over the start branch's dimmed screens. The cloud's keys run the
 * actions of the bar's controls, the Comments tab and the Agent tab.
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
  comments,
  panel,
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
  comments: ViewerComments;
  /** The right panel's tab and the package's handle, from the panel's owner. */
  panel: Required<Pick<ViewerHostProps, "panel" | "viewerRef">>;
  presence?: ViewerPresence;
}) {
  // The package draws its own chrome around the cloud's slots, so it takes
  // the scheme the app chrome is drawn in rather than resolving one of its own.
  const theme = useReaderScheme();
  const { showTab: showAgent } = agent;
  const { showTab: showComments } = comments;
  const { onPanel } = slots;
  // The pill offers the switcher once it names the reference.
  const switcher = slots.subject.label !== undefined;
  const projects = slots.session !== undefined;
  const hostKeys = useMemo(
    () =>
      viewerHostKeys({ showComments, showAgent, switcher, projects, onPanel }),
    [showComments, showAgent, switcher, projects, onPanel],
  );
  const commentsView = comments.onStageView;
  const contextView = agent.context.onStageView;
  const onStageView = useCallback(
    (event: StageViewEvent) => {
      commentsView(event);
      contextView(event);
    },
    [commentsView, contextView],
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
        comments: comments.hostTab,
        pick: comments.pickPrompt,
        agent: agent.hostTab,
        ...liveStageSlots(entry),
      }}
      markers={comments.markers}
      onMarkerChange={comments.onMarkerChange}
      onPickStart={comments.onPickStart}
      onPickEnd={comments.onPickEnd}
      sourceTag={catalogue.source?.tag}
      onSourceChange={catalogue.source?.onSourceChange}
      onSourceClear={catalogue.source?.clear}
      onStageView={onStageView}
      onStageSelection={agent.context.onStageSelection}
      panel={panel.panel}
      viewerRef={panel.viewerRef}
      hostKeys={hostKeys}
      presence={presence}
      onSearchKey={() => slots.onPanel("search")}
      liveStart={catalogue.liveStart}
    />
  );
}
