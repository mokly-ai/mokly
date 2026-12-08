import type { ReactNode } from "react";

import type { ColorScheme, Viewport } from "@mokly/mokly";
import { CanvasStage } from "@mokly/ui/canvas-stage";
import { ChangeStatus } from "@mokly/ui/change-status";
import { EntryBar } from "@mokly/ui/entry-bar";
import { WorkspaceLayout } from "@mokly/ui/workspace-layout";

import { staticNoop } from "../../../components/static-controls";
import { currentScreen } from "../../../fixtures/viewer-catalogue";

import { PublishedBrowse } from "./published-browse";
import { canvasView } from "./published-canvas";
import { sectionFrames } from "./published-frame";
import {
  pickedFrame,
  pickerFrames,
  screenFrames,
  shownStatus,
} from "./published-frames";
import { PublishedChanges, PublishedPanel } from "./published-panel";
import type { DrawnPanelTab } from "./published-panel";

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
 * panel with Browse, Inspect and Changes. A phone drawing shows the compact layout:
 * the entry bar with the frame picker and the one frame of the document's
 * scheme, with the panel's sheet closed. Each frame holds the sample screen
 * in its own scheme. The status and the band describe the shown frames. The
 * canvas keeps the view of `canvasView`, because a static document cannot
 * measure its stage.
 *
 * `tab` selects the right panel's tab, and the Changes tab draws
 * `changesStart` before the comparison band. The drawing's embedded layout
 * draws the dock over the canvas's bottom, as the app's does, so the
 * workspace draws none.
 */
export function PublishedWorkspace({
  viewport,
  colorScheme,
  tab = "browse",
  changesStart,
}: {
  viewport: Viewport;
  /** The scheme that the reader asked for, the document's own. */
  colorScheme: ColorScheme;
  tab?: DrawnPanelTab;
  /** What the Changes tab's body draws first, such as the cloud's check. */
  changesStart?: ReactNode;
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
        <PublishedPanel
          changes={
            currentScreen.changed ? (
              <PublishedChanges
                eligible={status === "Changed"}
                start={changesStart}
              />
            ) : undefined
          }
          browse={<PublishedBrowse status={status} />}
          tab={shownTab(tab)}
        />
      }
      preview={
        <CanvasStage
          interactive={false}
          routed
          section={{
            compact,
            frames: sectionFrames(frames),
            interactive: false,
            kind: "screen",
            path: currentScreen.path,
            status: <ChangeStatus status={status} />,
            title: currentScreen.title,
          }}
          view={canvasView(viewport, frames)}
        />
      }
    />
  );
}
