import { desktopAccessToken } from "../api/desktop-auth";
import { ApiError } from "../api/errors";
import { apiOrigin } from "../config";
import { isDesktopShell } from "../navigation/desktop-shell";

import type { LiveClientOptions } from "./live-client";
import type { RecoveryRead } from "./live-reconnect";
import { projectReads } from "./project-reads";
import { getProject } from "./projects";

async function readProjectForReconnect(
  projectId: string,
): Promise<RecoveryRead> {
  try {
    await getProject(projectId);
    return "success";
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 401 &&
      error.status !== 429
    )
      return "denied";
    return "retry";
  }
}

/** The browser sends its session cookie and the desktop sends a subprotocol. */
export const liveBrowserOptions: LiveClientOptions = {
  apiOrigin,
  openSocket: (url, signal) => {
    if (!isDesktopShell()) return new WebSocket(url);
    return desktopAccessToken().then((token) => {
      signal.throwIfAborted();
      if (!token) throw new Error("The desktop has no access token");
      return new WebSocket(url, ["mokly.live.v1", "mokly.bearer." + token]);
    });
  },
  readAfterAccessLost: (projectId) =>
    isDesktopShell() ? readProjectForReconnect(projectId) : undefined,
  schedule: (delay, run) => {
    const timer = setTimeout(run, delay);
    return () => clearTimeout(timer);
  },
  visible: () =>
    typeof document === "undefined" || document.visibilityState === "visible",
  onVisibilityChange: (update) => {
    if (typeof document === "undefined") return () => undefined;
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  },
  projectReads,
  random: Math.random,
};
