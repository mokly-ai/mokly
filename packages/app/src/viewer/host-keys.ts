import type { ViewerHostKey } from "@mokly/viewer";

import { agentCopy } from "./agent/copy";
import { agentTabId } from "./agent/tab-id";
import { commentCopy } from "./comments/copy";
import { commentsTabId } from "./comments/tab-id";
import type { PanelId } from "./selection";

/** The key that opens History, which its control's key tooltip names. */
export const historyKey = "Shift+h";

/** What the cloud's keys act on, from the controls that the bar offers. */
export interface HostKeyActions {
  /** Makes the Comments tab current; absent for a reader without the tab. */
  showComments: (() => void) | undefined;
  /** Makes the Agent tab current; absent for a reader without the tab. */
  showAgent: (() => void) | undefined;
  /** Whether the publication pill offers the switcher, once it names a reference. */
  switcher: boolean;
  /** Whether the reader has projects to switch between: one who is signed in. */
  projects: boolean;
  /** Opens a panel or palette tab through the bar's action. */
  onPanel: (panel: PanelId) => void;
}

/**
 * The cloud's keys, which the viewer's key sheet lists in its Project group
 * in this order: `c` makes the Comments tab current, `a` makes the Agent tab
 * current, Shift+B opens Branches in the command palette, Shift+P opens the
 * Projects panel, and Shift+H opens History in the palette. Each key runs the
 * action of the control that offers it. Each only shows a part of the viewer,
 * so each also acts from a canvas frame.
 */
export function viewerHostKeys(actions: HostKeyActions): ViewerHostKey[] {
  const { showComments, showAgent, onPanel } = actions;
  const keys: ViewerHostKey[] = [];
  if (showComments) {
    keys.push({
      id: "comments",
      key: "c",
      label: commentCopy.title,
      tab: commentsTabId,
      frames: true,
      run: showComments,
    });
  }
  if (showAgent) {
    keys.push({
      id: "agent",
      key: "a",
      label: agentCopy.tab,
      tab: agentTabId,
      frames: true,
      run: showAgent,
    });
  }
  if (actions.switcher) {
    keys.push({
      id: "switcher",
      key: "Shift+b",
      label: "Switch branch",
      frames: true,
      run: () => onPanel("switcher"),
    });
  }
  if (actions.projects) {
    keys.push({
      id: "projects",
      key: "Shift+p",
      label: "Switch project",
      frames: true,
      run: () => onPanel("projects"),
    });
  }
  keys.push({
    id: "history",
    key: historyKey,
    label: "History",
    frames: true,
    run: () => onPanel("history"),
  });
  return keys;
}
