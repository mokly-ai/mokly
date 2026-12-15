import { readLiveMessage } from "../api/live-messages";
import type { ClientEvent, LiveNotice, PresenceMessage } from "../api/types";
import { liveProjectUrl } from "../navigation/paths";

import { liveBrowserOptions } from "./live-browser";
import { LiveReconnect } from "./live-reconnect";
import type { LiveFailure, RecoveryRead } from "./live-reconnect";
import type { ProjectReads } from "./project-reads";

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

export interface LiveClientOptions {
  apiOrigin: string;
  openSocket: (url: URL, signal: AbortSignal) => Socket | Promise<Socket>;
  readAfterAccessLost?: (
    projectId: string,
  ) => Promise<RecoveryRead> | undefined;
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
  /** The newest socket; it is the open one while the state is up. */
  socket?: Socket;
}

// A short tab switch keeps the socket and avoids another upgrade and catch-up read.
const hiddenCloseMs = 30_000;

function setState(project: ProjectSocket, state: LiveState) {
  if (project.state === state) return;
  project.state = state;
  for (const subscriber of project.subscribers) subscriber.onState?.(state);
}

function resync(project: ProjectSocket) {
  for (const subscriber of project.subscribers) subscriber.onResync?.();
}

function notifyFailedOpen(project: ProjectSocket) {
  for (const subscriber of project.subscribers) subscriber.onFailedOpen?.();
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
    project.socket = undefined;
    setState(project, "down");
  }

  function updateConnection(projectId: string, project: ProjectSocket) {
    if (canConnect(project)) {
      project.cancelHiddenClose?.();
      project.cancelHiddenClose = undefined;
      if (project.closeSocket) return;
      if (project.reconnect.ready) connect(projectId, project);
      else
        project.reconnect.recoverAccess(
          () => options.readAfterAccessLost?.(projectId),
          () => notifyFailedOpen(project),
          () => updateConnection(projectId, project),
        );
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

  function backOff(
    projectId: string,
    project: ProjectSocket,
    reason: LiveFailure,
  ) {
    project.reconnect.failed(reason, options.projectReads.sent(), () =>
      updateConnection(projectId, project),
    );
  }

  function connect(projectId: string, project: ProjectSocket) {
    const events = new AbortController();
    let socket: Socket | undefined;
    project.closeSocket = () => {
      events.abort();
      if (project.state === "down") backOff(projectId, project, "failed-open");
      socket?.close();
    };
    const disconnected = (reason: LiveFailure) => {
      if (events.signal.aborted) return;
      const wasOpen = project.state === "up";
      events.abort();
      project.closeSocket = undefined;
      project.socket = undefined;
      if (!wasOpen) notifyFailedOpen(project);
      backOff(projectId, project, wasOpen ? reason : "failed-open");
      setState(project, "down");
    };
    const openFailed = () => disconnected("failed-open");
    const attach = (opened: Socket) => {
      if (events.signal.aborted) {
        opened.close();
        return;
      }
      socket = opened;
      project.socket = opened;
      listen(opened, project, events, disconnected);
    };
    try {
      const opening = options.openSocket(
        liveProjectUrl(options.apiOrigin, projectId),
        events.signal,
      );
      if (opening instanceof Promise) void opening.then(attach, openFailed);
      else attach(opening);
    } catch {
      openFailed();
    }
  }

  function listen(
    socket: Socket,
    project: ProjectSocket,
    events: AbortController,
    disconnected: (reason: LiveFailure) => void,
  ) {
    const listener = { signal: events.signal };
    socket.addEventListener(
      "close",
      (event) => {
        disconnected(
          "code" in event && event.code === 4403 ? "access-lost" : "closed",
        );
      },
      listener,
    );
    socket.addEventListener(
      "error",
      () => {
        disconnected("closed");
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

export const liveClient = createLiveClient(liveBrowserOptions);
