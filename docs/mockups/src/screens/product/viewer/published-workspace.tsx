import type { ReactNode } from "react";

import type { ColorScheme, Viewport } from "@mokly/mokly";
import { CanvasStage } from "@mokly/ui/canvas-stage";
import { ChangeStatus } from "@mokly/ui/change-status";
import { EntryBar } from "@mokly/ui/entry-bar";
import type { SelectedInstance } from "@mokly/ui/inspect-selection";
import type { PanelTab } from "@mokly/ui/panel-tabs";
import { WorkspaceLayout } from "@mokly/ui/workspace-layout";

import { staticNoop } from "../../../components/static-controls";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { canvasView, pickView } from "./published-canvas";
import { pickedSelection, sectionFrames } from "./published-frame";
import type { SessionStage } from "./published-frame";
import {
  pickedFrame,
  pickerFrames,
  screenFrames,
  shownStatus,
} from "./published-frames";
import { PublishedInspect } from "./published-inspect";
import { PublishedChanges, PublishedPanel } from "./published-panel";

/**
 * The right panel's shown tab, which the drawing's dock names too: the tab
 * that the drawing asks for, or Inspect for a screen that did not change,
 * which has no Changes tab.
 */
export function shownTab(tab: PanelTab): PanelTab {
  return currentScreen.changed ? tab : "inspect";
}

/** The props that hand Inspect a selection, when there is one. */
function selectionOf(selection: SelectedInstance | undefined) {
  return selection === undefined ? {} : { selection };
}

/**
 * The workspace of the screen the reader is on, as the viewer draws it on the
 * canvas, with every control a native control or a picture of itself, so the
 * drawing runs no script. A desktop drawing shows the screen's section with
 * Desktop beside Mobile and Light above Dark, the zoom pill, and the right
 * panel with Inspect, Changes and the Agent tab. A phone drawing shows the
 * compact layout: the entry bar with the frame picker and the one frame of
 * the document's scheme, with the panel's sheet closed. Each frame holds the
 * sample screen in its own scheme. The status and the band describe the
 * shown frames. The canvas keeps the view of `canvasView`, because a static
 * document cannot measure its stage.
 *
 * `tab` selects the right panel's tab, and the Changes tab draws
 * `changesStart` before the comparison band. The drawing's embedded layout
 * draws the dock over the canvas's bottom, as the app's does, so the
 * workspace draws none. `overlay` covers the preview pane, which the
 * package's own stage overlay covers in the app, under the right panel and
 * the dock.
 *
 * `agentPanel` is the right panel on the cloud's Agent tab, which takes the
 * panel's place while the agents panel is open, and `session` puts an open
 * session's screens in the frames. The Agent tab floats over the canvas as
 * Inspect does, so the canvas keeps its room.
 */
export function PublishedWorkspace({
  viewport,
  colorScheme,
  overlay,
  tab = "inspect",
  changesStart,
  session,
  agentPanel,
}: {
  viewport: Viewport;
  /** The scheme that the reader asked for, the document's own. */
  colorScheme: ColorScheme;
  overlay?: ReactNode;
  tab?: PanelTab;
  /** What the Changes tab's body draws first, such as the cloud's check. */
  changesStart?: ReactNode;
  session?: SessionStage;
  agentPanel?: ReactNode;
}) {
  const compact = viewport === "mobile";
  const picked = pickedFrame(colorScheme);
  const frames = compact ? [picked] : screenFrames;
  const status = shownStatus(frames);
  return (
    <WorkspaceLayout
      entryBar={
        <EntryBar
          picker={
            compact
              ? {
                  frames: pickerFrames,
                  onChange: staticNoop,
                  value: picked.key,
                }
              : undefined
          }
          status={<ChangeStatus status={status} />}
          title={currentScreen.title}
        />
      }
      panel={
        agentPanel ?? (
          <PublishedPanel
            changes={
              currentScreen.changed ? (
                <PublishedChanges
                  eligible={status === "Changed"}
                  start={changesStart}
                />
              ) : undefined
            }
            inspect={
              <PublishedInspect
                status={status}
                {...selectionOf(pickedSelection(session, frames[0]))}
              />
            }
            tab={shownTab(tab)}
          />
        )
      }
      preview={
        <CanvasStage
          interactive={false}
          routed
          section={{
            compact,
            frames: sectionFrames(frames, session),
            interactive: false,
            kind: "screen",
            path: currentScreen.path,
            status: <ChangeStatus status={status} />,
            title: currentScreen.title,
          }}
          view={
            // A pick on desktop zooms in on the frame that holds it, as the
            // member does to pick, so its selection reads.
            (session?.picked !== undefined || session?.picking === true) &&
            !compact
              ? pickView()
              : canvasView(viewport, frames)
          }
        />
      }
      previewStatus={
        overlay === undefined ? undefined : (
          <div className="fo-stage-overlay-static" data-mkc-stage-overlay="">
            {overlay}
          </div>
        )
      }
    />
  );
}
