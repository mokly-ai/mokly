import { useCallback, useEffect, useRef, useState } from "react";

import { browserSchedule, watchAgentBranchReader } from "../data/agent-reader";
import { liveClient } from "../data/live-client";
import type { PublicationRef } from "../data/publications";
import {
  getViewSandbox,
  reportViewSandboxReader,
  startViewSandbox,
} from "../data/view-sandboxes";

import {
  needsResume,
  readIntervalMs,
  refusedStage,
  viewSandboxStage,
} from "./view-sandbox";
import type { ViewSandboxStage } from "./view-sandbox";

/** What one visit to a reference's view sandbox needs from the address. */
export interface ViewSandboxVisit {
  projectId: string;
  reference: PublicationRef;
  /** The pinned commit of an address at one commit, or null for the head. */
  commit: string | null;
  /** A project whose repository is not connected shows the repository card. */
  repositoryConnected: boolean;
  /**
   * Whether the project's socket admits the reader. Without it the visit
   * follows the sandbox by its reads alone.
   */
  noticed: boolean;
  /**
   * Whether the reader's stored screens of the commit stay under the live
   * screens, so that a serve that stops shows them again.
   */
  stored?: boolean;
  /**
   * Whether the sandbox gets a commit ready behind the stage: the start
   * route is called once, a paused sandbox is not resumed, and no reader is
   * reported, because the stage does not show it.
   */
  behind?: boolean;
}

const starting: ViewSandboxStage = { kind: "starting" };

/**
 * Start a reference's view sandbox when the stage chooses it, and follow it:
 * on its live notices, and without a socket every 3 seconds while it starts
 * and every 60 seconds otherwise, from a visible tab. A paused sandbox is
 * resumed through the start route, and a lost one shows the failed card,
 * whose Try again starts it again. While the live screens show, a visible tab
 * reports a reader once a minute. A project whose repository is not
 * connected shows the repository card without a start.
 */
export function useViewSandbox(visit: ViewSandboxVisit | undefined): {
  stage: ViewSandboxStage;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [held, setHeld] = useState<{
    key: string;
    stage: ViewSandboxStage;
  }>();
  const projectId = visit?.projectId;
  const ref = visit?.reference;
  const commit = visit?.commit ?? null;
  const connected = visit?.repositoryConnected ?? true;
  const noticed = visit?.noticed ?? false;
  const stored = visit?.stored ?? false;
  const behind = visit?.behind ?? false;
  const key =
    ref === undefined
      ? ""
      : `${projectId}|${ref.kind === "branch" ? ref.name : ref.number}|${commit}|${attempt}|${stored}|${behind}`;
  const reference = useRef(ref);
  reference.current = ref;

  useEffect(() => {
    const visited = reference.current;
    if (projectId === undefined || visited === undefined || !connected) return;
    if (typeof document === "undefined") return;
    const project: string = projectId;
    const shownRef: PublicationRef = visited;
    let shown: ViewSandboxStage = starting;
    let id: string | undefined;
    let stopped = false;
    let reading = false;
    let socket = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visible = () => document.visibilityState === "visible";
    const show = (stage: ViewSandboxStage) => {
      shown = stage;
      if (!stopped) setHeld({ key, stage });
    };

    function schedule() {
      clearTimeout(timer);
      if (stopped || reading || !visible() || id === undefined) return;
      if (shown.kind === "failed" || (socket && shown.kind === "live")) return;
      timer = setTimeout(() => void read(), readIntervalMs(shown));
    }

    /**
     * Apply one answer of the start or of a read. A read that finds the
     * sandbox paused resumes it through the start route; a start that
     * answers paused waits for the next read rather than start again.
     */
    async function settle(
      load: () => ReturnType<typeof startViewSandbox>,
      started: boolean,
    ) {
      reading = true;
      try {
        const answer = await load();
        if (stopped) return;
        id = answer.id;
        show(viewSandboxStage(answer, shown, stored));
      } catch (caught) {
        if (stopped) return;
        if (id === undefined) show(refusedStage(caught));
      } finally {
        reading = false;
        if (!stopped && !started && !behind && needsResume(shown)) void start();
        else schedule();
      }
    }

    function start() {
      return settle(() => startViewSandbox(project, shownRef, commit), true);
    }

    function read() {
      if (stopped || reading || id === undefined || !visible()) return;
      const viewSandboxId = id;
      return settle(() => getViewSandbox(project, viewSandboxId), false);
    }

    const leave = noticed
      ? liveClient.subscribe(project, {
          kinds: ["view-sandbox", "connect-link"],
          onNotice(notice) {
            const link =
              shown.kind === "live" || shown.kind === "starting"
                ? shown.sandbox?.sandbox.link
                : undefined;
            if (
              (notice.kind === "view-sandbox" && notice.id === id) ||
              (notice.kind === "connect-link" &&
                (!link || notice.id === link.id))
            )
              void read();
          },
          onResync: () => void read(),
          onState(state) {
            socket = state === "up";
            schedule();
          },
        })
      : undefined;
    const visibilityChanged = () => (visible() ? void read() : undefined);
    document.addEventListener("visibilitychange", visibilityChanged);
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibilityChanged);
      leave?.();
    };
  }, [key, projectId, connected, noticed, commit, stored, behind]);

  const stage: ViewSandboxStage = !connected
    ? { kind: "repository" }
    : held?.key === key
      ? held.stage
      : starting;
  const liveId =
    stage.kind === "live" && !behind ? stage.sandbox.id : undefined;
  useEffect(() => {
    if (projectId === undefined || liveId === undefined) return;
    return watchAgentBranchReader({
      projectId,
      branchId: liveId,
      report: reportViewSandboxReader,
      schedule: browserSchedule,
    });
  }, [projectId, liveId]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { stage, retry };
}
