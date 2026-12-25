import type { ReactNode } from "react";

import type { ColorScheme, Viewport } from "@mokly/mokly";
import { CanvasStage } from "@mokly/ui/canvas-stage";
import type { CanvasView } from "@mokly/ui/canvas-stage";
import { ChangeStatus } from "@mokly/ui/change-status";
import { EntryBar } from "@mokly/ui/entry-bar";
import { WorkspaceLayout } from "@mokly/ui/workspace-layout";

import { staticNoop } from "../../../components/static-controls";
import { currentScreen } from "../../../fixtures/viewer-catalogue";
import type { SampleChange } from "../../../fixtures/viewer-catalogue";

import { PublishedBrowse } from "./published-browse";
import { canvasView } from "./published-canvas";
import { sectionFrames } from "./published-frame";
import {
  addressedFrames,
  pickedFrame,
  pickerFrames,
  screenFrames,
  shownStatus,
} from "./published-frames";
import type { ScreenFrame } from "./published-frames";
import { PublishedChanges, PublishedPanel } from "./published-panel";
import type { DrawnPanelTab } from "./published-panel";
import type { SampleSelection } from "./sample-screen";

/**
 * The right panel's shown tab, which the drawing's dock names too: the tab
 * that the drawing asks for, or Browse for a screen that did not change,
 * which has no Changes tab.
 */
export function shownTab(tab: DrawnPanelTab): DrawnPanelTab {
  return currentScreen.changed ? tab : "browse";
}

/**
 * The workspace of the screen the reader is on, as the viewer draws it on the
 * canvas, with every control a native control or a picture of itself, so the
 * drawing runs no script. A desktop drawing shows the screen's section with
 * Desktop beside Mobile and Light above Dark, the zoom pill, and the right
 * panel with Browse, Inspect, Changes and the Agent tab. A phone drawing
 * shows the compact layout: the entry bar with the frame picker and the one
 * frame of the document's scheme, with the panel's sheet closed. Each frame
 * holds the sample screen in its own scheme. The status and the band
 * describe the shown frames. The canvas keeps the view of `canvasView`,
 * because a static document cannot measure its stage.
 *
 * `tab` selects the right panel's tab, and the Changes tab draws
 * `changesStart` before the comparison band. The drawing's embedded layout
 * draws the dock over the canvas's bottom, as the app's does, so the
 * workspace draws none. `overlay` covers the preview pane under the right
 * panel and the dock, such as the note over the start branch's dimmed
 * screens while an agent branch's sandbox starts. `previewNote` stands over the
 * preview without covering it, such as the status of a prop edit's render
 * or the compact bar's note of a newer commit.
 *
 * `hostPanel` is the right panel on one of the cloud's host tabs, the
 * Comments tab or the Agent tab, which takes the panel's place while that
 * tab shows, at the panel's width, and `commentsTab` and `agentTab` say
 * whether the strip lists those tabs for a reader on Browse. `change` draws
 * the screens as the scenario's recorded change left them. The stage's tag row adds
 * nothing after the change status. A host tab floats over the canvas as
 * Inspect does, and the canvas keeps the view that clears it.
 *
 * `view` is the canvas's view where the drawing gives one, such as the frame
 * of an open thread, which the host moved the stage to, and `frames` the
 * frames that the reader's Frames filter or frame picker shows, where they
 * are not the drawing's own. `addressedView` is the view that the address
 * names, whose frames the stage shows and whose viewport the filter shows.
 */
export function PublishedWorkspace({
  viewport,
  colorScheme,
  commit,
  overlay,
  previewNote,
  tab = "browse",
  changesStart,
  change,
  selected,
  hostPanel,
  commentsTab,
  agentTab,
  view,
  frames: shownFrames,
  addressedView,
}: {
  viewport: Viewport;
  /** The scheme that the reader asked for, the document's own. */
  colorScheme: ColorScheme;
  commit: string | undefined;
  overlay?: ReactNode;
  previewNote?: ReactNode;
  tab?: DrawnPanelTab;
  /** What the Changes tab's body draws first, such as the cloud's check. */
  changesStart?: ReactNode;
  change?: SampleChange | undefined;
  /** The part of the first frame that the reader selected. */
  selected?: SampleSelection | undefined;
  hostPanel?: ReactNode;
  commentsTab: boolean;
  agentTab: boolean;
  view?: CanvasView;
  frames?: readonly ScreenFrame[];
  addressedView?: string | undefined;
}) {
  const compact = viewport === "mobile";
  const addressed =
    addressedView === undefined
      ? undefined
      : addressedFrames(addressedView, compact);
  const frames =
    shownFrames ??
    addressed ??
    (compact ? [pickedFrame(colorScheme)] : screenFrames);
  const picked = frames[0] ?? pickedFrame(colorScheme);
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
        hostPanel ?? (
          <PublishedPanel
            changes={
              currentScreen.changed ? (
                <PublishedChanges
                  eligible={status === "Changed"}
                  start={changesStart}
                />
              ) : undefined
            }
            browse={
              <PublishedBrowse
                status={status}
                viewport={addressed?.[0]?.viewport}
              />
            }
            tab={shownTab(tab)}
            comments={commentsTab}
            agent={agentTab}
          />
        )
      }
      preview={
        <CanvasStage
          interactive={false}
          routed
          section={{
            compact,
            frames: sectionFrames(frames, commit, change, selected),
            interactive: false,
            kind: "screen",
            path: currentScreen.path,
            status: <ChangeStatus status={status} />,
            title: currentScreen.title,
          }}
          view={view ?? canvasView(viewport, frames)}
        />
      }
      previewStatus={
        overlay === undefined && previewNote === undefined ? undefined : (
          <>
            {overlay !== undefined && (
              <div
                className="fo-stage-overlay-static"
                data-mkc-stage-overlay=""
              >
                {overlay}
              </div>
            )}
            {previewNote}
          </>
        )
      }
    />
  );
}
