import type { LiveNotice, LiveSignal } from "../api/types";
import { apiOrigin } from "../config";
import { liveProjectPath } from "../navigation/paths";

import { LiveReconnect } from "./live-reconnect";
import type { LiveFailure } from "./live-reconnect";
import { projectReads } from "./project-reads";
import type { ProjectReads } from "./project-reads";

export type LiveState = "down" | "up";

/** The notices, recovery signals and connection state a project reader needs. */
export interface LiveSubscription {
  kinds?: readonly LiveNotice["kind"][];
  onNotice?: (notice: LiveNotice) => void;
  onResync?: () => void;
  onState?: (state: LiveState) => void;
  /** Keep the project connected while the tab is hidden. */
  background?: boolean;
}

export interface LiveClient {
  /** Follow a project and return the function that leaves it. */
  subscribe: (projectId: string, subscription: LiveSubscription) => () => void;
}

interface Socket extends EventTarget {
  close: () => void;
}

interface LiveClientOptions {
  apiOrigin: string;
  openSocket: (url: URL) => Socket;
  schedule: (delayMs: number, run: () => void) => () => void;
  visible: () => boolean;
  onVisibilityChange: (update: () => void) => () => void;
  projectReads: ProjectReads;
  random: () => number;
}

interface ProjectSocket {
  subscribers: Set<LiveSubscription>;
  state: LiveState;
  reconnect: LiveReconnect;
  closeSocket?: () => void;
  cancelHiddenClose?: () => void;
}

// A short tab switch keeps the socket and avoids another upgrade and catch-up read.
const hiddenCloseMs = 30_000;

/** The project's WebSocket endpoint on the API origin. */
export function liveProjectUrl(origin: string, projectId: string): URL {
  const url = new URL(liveProjectPath(projectId), origin);
  if (url.protocol === "https:") url.protocol = "wss:";
  if (url.protocol === "http:") url.protocol = "ws:";
  return url;
}

function isLiveSignal(message: unknown): message is LiveSignal {
  if (message === null || typeof message !== "object" || !("type" in message)) {
    return false;
  }
  return (
    message.type === "resync" ||
    (message.type === "notice" &&
      "kind" in message &&
      typeof message.kind === "string" &&
      "id" in message &&
      typeof message.id === "string" &&
      "sequence" in message &&
      typeof message.sequence === "number" &&
      Number.isInteger(message.sequence))
  );
}

function readSignal(data: unknown): LiveSignal | undefined {
  if (typeof data !== "string") return undefined;
  try {
    const message: unknown = JSON.parse(data);
    return isLiveSignal(message) ? message : undefined;
  } catch {
    return undefined;
  }
}

function setState(project: ProjectSocket, state: LiveState) {
  if (project.state === state) return;
  project.state = state;
  for (const subscriber of project.subscribers) subscriber.onState?.(state);
}

function resync(project: ProjectSocket) {
  for (const subscriber of project.subscribers) subscriber.onResync?.();
}

/** Share one socket per subscribed project. The caller owns member admission. */
export function createLiveClient(options: LiveClientOptions): LiveClient {
  const projects = new Map<string, ProjectSocket>();
  let cancelVisibility: (() => void) | undefined;
  let cancelProjectRead: (() => void) | undefined;

  function canConnect(project: ProjectSocket): boolean {
    return (
      project.subscribers.size > 0 &&
      (options.visible() ||
        [...project.subscribers].some((subscriber) => subscriber.background))
    );
  }

  function close(project: ProjectSocket) {
    project.closeSocket?.();
    project.closeSocket = undefined;
    setState(project, "down");
  }

  function updateConnection(projectId: string, project: ProjectSocket) {
    if (canConnect(project)) {
      project.cancelHiddenClose?.();
      project.cancelHiddenClose = undefined;
      if (!project.closeSocket && project.reconnect.ready)
        connect(projectId, project);
      return;
    }

    if (project.closeSocket && !project.cancelHiddenClose) {
      project.cancelHiddenClose = options.schedule(hiddenCloseMs, () => {
        project.cancelHiddenClose = undefined;
        if (!canConnect(project)) close(project);
      });
    }
  }

  function updateVisibility() {
    for (const [projectId, project] of projects)
      updateConnection(projectId, project);
  }

  function projectRead(projectId: string, requestNumber: number) {
    const project = projects.get(projectId);
    if (project?.reconnect.acceptRead(requestNumber))
      updateConnection(projectId, project);
  }

  function connect(projectId: string, project: ProjectSocket) {
    const failed = (reason: LiveFailure) => {
      project.reconnect.failed(reason, options.projectReads.sent(), () =>
        updateConnection(projectId, project),
      );
    };
    let socket: Socket;
    try {
      socket = options.openSocket(liveProjectUrl(options.apiOrigin, projectId));
    } catch {
      failed("failed-open");
      return;
    }

    const events = new AbortController();
    const listener = { signal: events.signal };
    project.closeSocket = () => {
      events.abort();
      if (project.state === "down") failed("failed-open");
      socket.close();
    };
    const disconnected = (event: Event) => {
      events.abort();
      project.closeSocket = undefined;
      const closeReason =
        "code" in event && event.code === 4403 ? "access-lost" : "closed";
      failed(project.state === "up" ? closeReason : "failed-open");
      setState(project, "down");
    };
    socket.addEventListener("close", disconnected, listener);
    socket.addEventListener(
      "error",
      (event) => {
        disconnected(event);
        socket.close();
      },
      listener,
    );
    socket.addEventListener(
      "open",
      () => {
        project.reconnect.opened();
        setState(project, "up");
        resync(project);
      },
      listener,
    );
    socket.addEventListener(
      "message",
      (event) => {
        if (project.state !== "up" || !(event instanceof MessageEvent)) return;
        const signal = readSignal(event.data);
        if (!signal) return;
        if (signal.type === "resync") {
          resync(project);
          return;
        }
        for (const subscriber of project.subscribers) {
          if (subscriber.kinds?.includes(signal.kind))
            subscriber.onNotice?.(signal);
        }
      },
      listener,
    );
  }

  return {
    subscribe(projectId, subscription) {
      if (
        !subscription.kinds?.length &&
        !subscription.onNotice &&
        !subscription.onResync &&
        !subscription.onState
      )
        return () => undefined;

      const existing = projects.get(projectId);
      const project: ProjectSocket = existing ?? {
        subscribers: new Set<LiveSubscription>(),
        state: "down",
        reconnect: new LiveReconnect(options.schedule, options.random),
      };
      const subscriber = { ...subscription };
      project.subscribers.add(subscriber);
      if (!existing) projects.set(projectId, project);
      cancelVisibility ??= options.onVisibilityChange(updateVisibility);
      cancelProjectRead ??= options.projectReads.listen(projectRead);
      subscriber.onState?.(project.state);
      updateConnection(projectId, project);
      return () => {
        if (!project.subscribers.delete(subscriber)) return;
        if (project.subscribers.size) {
          updateConnection(projectId, project);
          return;
        }
        project.cancelHiddenClose?.();
        project.cancelHiddenClose = undefined;
        close(project);
        // A replacement subscriber must share the same backoff and read wait.
        if (project.reconnect.recovering) return;

        projects.delete(projectId);
        if (projects.size === 0) {
          cancelVisibility?.();
          cancelVisibility = undefined;
          cancelProjectRead?.();
          cancelProjectRead = undefined;
        }
      };
    },
  };
}

/** The browser connects with its API session cookie. */
export const liveClient = createLiveClient({
  apiOrigin,
  openSocket: (url) => new WebSocket(url),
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
});
