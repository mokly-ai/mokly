import { useEffect, useRef, useState } from "react";

import type { AgentFoot } from "./state";

/**
 * Give the reader's composer back when the settings close over the no-login
 * notice: the refusal goes, so the composer shows again with the reader's
 * message, its field takes the focus, and the next send asks Mokly again. A
 * send that no login can run brings the notice back, with the message kept.
 * The settings can close with no change, so only the next send tells. The
 * reader can repair a login from any session, so each close of the settings
 * ends the no-login notice of every session, and only a notice in view gives
 * its field the focus.
 */
export function useNoLoginReturn(input: {
  /** Whether the address opens a settings pane. */
  settingsOpen: boolean;
  /** What stands under the log, or nothing where the tab shows no foot. */
  foot: AgentFoot["kind"] | undefined;
  /** Forget each refusal of the tab that a login can end. */
  clear: () => void;
  /** Move the focus to the composer's message field. */
  focus: () => void;
}): void {
  const { settingsOpen, foot, clear, focus } = input;
  const wasOpen = useRef(settingsOpen);
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    const closed = wasOpen.current && !settingsOpen;
    wasOpen.current = settingsOpen;
    if (!closed) return;
    clear();
    if (foot === "no-login") setReturning(true);
  }, [settingsOpen, foot, clear]);

  // The field takes the focus once the composer stands in the notice's place.
  useEffect(() => {
    if (!returning) return;
    setReturning(false);
    if (foot === "composer") focus();
  }, [returning, foot, focus]);
}
