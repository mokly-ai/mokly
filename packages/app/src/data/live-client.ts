import { readLiveMessage } from "../api/live-messages";
import type { ClientEvent, LiveNotice, PresenceMessage } from "../api/types";
import { apiOrigin } from "../config";
import { liveProjectPath } from "../navigation/paths";

export type LiveState = "down" | "up";

/** The notices, recovery signals and connection state a project reader needs. */
export interface LiveSubscription {
  kinds?: readonly LiveNotice["kind"][];
  onNotice?: (notice: LiveNotice) => void;
  onResync?: () => void;
  onState?: (state: LiveState) => void;
  /** Hear the project's presence list, joins, leaves and others' events. */
  onPresence?: (message: PresenceMessage) => void;
  /** Hear each socket of the project that closes before it opens. */
  onFailedOpen?: () => void;
  /** Keep the project connected while the tab is hidden. */
  background?: boolean;
}

export interface LiveClient {
  /** Follow a project and return the function that leaves it. */
  subscribe: (projectId: string, subscription: LiveSubscription) => () => void;
  /** Send a client event on the project's open socket; false when none is. */
  send: (projectId: string, event: ClientEvent) => boolean;
}

/** A socket that only hears notices, such as a test's, may leave out `send`. */
interface Socket extends EventTarget {
  close: () => void;
  send?: (data: string) => void;
}

interface LiveClientOptions {
  apiOrigin: string;
  openSocket: (url: URL) => Socket;
  schedule: (delayMs: number, run: () => void) => () => void;
  visible: () => boolean;
  onVisibilityChange: (update: () => void) => () => void;
  random: () => number;
}

interface ProjectSocket {
  subscribers: Set<LiveSubscription>;
  state: LiveState;
  retryDelay: number;
  closeSocket?: () => void;
  cancelRetry?: () => void;
  cancelHiddenClose?: () => void;
  /** The newest socket; it is the open one while the state is up. */
  socket?: Socket;
}

const firstRetryMs = 500;
const maxRetryMs = 15_000;
// A short tab switch keeps the socket and avoids another upgrade and catch-up read.
const hiddenCloseMs = 30_000;

/** The project's WebSocket endpoint on the API origin. */
export function liveProjectUrl(origin: string, projectId: string): URL {
  const url = new URL(liveProjectPath(projectId), origin);
  if (url.protocol === "https:") url.protocol = "wss:";
  if (url.protocol === "http:") url.protocol = "ws:";
  return url;
}

function setState(project: ProjectSocket, state: LiveState) {
  if (project.state === state) return;
  project.state = state;
  for (const subscriber of project.subscribers) subscriber.onState?.(state);
}

function resync(project: ProjectSocket) {
  for (const subscriber of project.subscribers) subscriber.onResync?.();
}

/**
 * Keep the newest socket for `send`, and report one that closes before it
 * opens. These listeners run before the client's own, which mark it down.
 */
function watchOpen(
  project: ProjectSocket,
  socket: Socket,
  signal: AbortSignal,
) {
  project.socket = socket;
  const failed = () => {
    if (project.state !== "down") return;
    for (const subscriber of project.subscribers) subscriber.onFailedOpen?.();
  };
  socket.addEventListener("close", failed, { signal });
  socket.addEventListener("error", failed, { signal });
}

/** Share one socket per subscribed project. The caller owns member admission. */
export function createLiveClient(options: LiveClientOptions): LiveClient {
  const projects = new Map<string, ProjectSocket>();
  let cancelVisibility: (() => void) | undefined;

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
      if (!project.closeSocket && !project.cancelRetry)
        connect(projectId, project);
      return;
    }

    project.cancelRetry?.();
    project.cancelRetry = undefined;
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

  function connect(projectId: string, project: ProjectSocket) {
    project.cancelRetry = undefined;
    if (!canConnect(project)) return;

    const retry = () => {
      if (!canConnect(project)) return;
      const delay = project.retryDelay;
      const jitter = Math.floor(delay * options.random() * 0.2);
      project.retryDelay = Math.min(delay * 2, maxRetryMs);
      project.cancelRetry = options.schedule(delay - jitter, () =>
        connect(projectId, project),
      );
    };
    let socket: Socket;
    try {
      socket = options.openSocket(liveProjectUrl(options.apiOrigin, projectId));
    } catch {
      retry();
      return;
    }

    const events = new AbortController();
    const listener = { signal: events.signal };
    watchOpen(project, socket, events.signal);
    project.closeSocket = () => {
      events.abort();
      socket.close();
    };
    const disconnected = () => {
      events.abort();
      project.closeSocket = undefined;
      retry();
      setState(project, "down");
    };
    socket.addEventListener("close", disconnected, listener);
    socket.addEventListener(
      "error",
      () => {
        disconnected();
        socket.close();
      },
      listener,
    );
    socket.addEventListener(
      "open",
      () => {
        project.retryDelay = firstRetryMs;
        setState(project, "up");
        resync(project);
      },
      listener,
    );
    socket.addEventListener(
      "message",
      (event) => {
        if (project.state !== "up" || !(event instanceof MessageEvent)) return;
        const signal = readLiveMessage(event.data);
        if (!signal) return;
        if (signal.type === "resync") {
          resync(project);
          return;
        }
        if (signal.type !== "notice") {
          for (const subscriber of project.subscribers)
            subscriber.onPresence?.(signal);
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
    send(projectId, event) {
      const project = projects.get(projectId);
      const socket = project?.state === "up" ? project.socket : undefined;
      if (!socket?.send) return false;
      socket.send(JSON.stringify(event));
      return true;
    },
    subscribe(projectId, subscription) {
      if (
        !subscription.kinds?.length &&
        !subscription.onNotice &&
        !subscription.onResync &&
        !subscription.onState &&
        !subscription.onPresence &&
        !subscription.onFailedOpen
      )
        return () => undefined;

      const existing = projects.get(projectId);
      const project: ProjectSocket = existing ?? {
        subscribers: new Set<LiveSubscription>(),
        state: "down",
        retryDelay: firstRetryMs,
      };
      const subscriber = { ...subscription };
      project.subscribers.add(subscriber);
      if (!existing) projects.set(projectId, project);
      cancelVisibility ??= options.onVisibilityChange(updateVisibility);
      subscriber.onState?.(project.state);
      updateConnection(projectId, project);
      return () => {
        if (!project.subscribers.delete(subscriber)) return;
        if (project.subscribers.size) {
          updateConnection(projectId, project);
          return;
        }
        projects.delete(projectId);
        if (projects.size === 0) {
          cancelVisibility?.();
          cancelVisibility = undefined;
        }
        project.cancelHiddenClose?.();
        project.cancelRetry?.();
        close(project);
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
  random: Math.random,
});
