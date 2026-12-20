import type { ViewerHostKey } from "@mokly/viewer";

import { agentCopy } from "./agent/copy";
import { agentTabId } from "./agent/tab-id";
import type { PanelId } from "./selection";

/** What the cloud's keys act on, from the controls that the bar offers. */
export interface HostKeyActions {
  /** Makes the Agent tab current; absent for a reader without the tab. */
  showAgent: (() => void) | undefined;
  /** Whether the publication pill offers the switcher, once it names a reference. */
  switcher: boolean;
  /** Opens a panel, as the bar's control that carries it does. */
  onPanel: (panel: PanelId) => void;
}

/**
 * The cloud's keys, which the viewer's key sheet lists in its Project group
 * in this order: `a` makes the Agent tab current, Shift+B opens the
 * publication switcher, and Shift+H opens History. Each key runs the action of
 * the control that offers it, and a control that the reader is not offered
 * gives no key.
 */
export function viewerHostKeys(actions: HostKeyActions): ViewerHostKey[] {
  const { showAgent, onPanel } = actions;
  const keys: ViewerHostKey[] = [];
  if (showAgent) {
    keys.push({
      id: "agent",
      key: "a",
      label: agentCopy.tab,
      tab: agentTabId,
      run: showAgent,
    });
  }
  if (actions.switcher) {
    keys.push({
      id: "switcher",
      key: "Shift+b",
      label: "Switch branch",
      run: () => onPanel("switcher"),
    });
  }
  keys.push({
    id: "history",
    key: "Shift+h",
    label: "History",
    run: () => onPanel("history"),
  });
  return keys;
}
