import { useCallback, useEffect, useRef, useState } from "react";

import { browserSchedule, watchAgentBranchReader } from "../data/agent-reader";
import { liveClient } from "../data/live-client";
import type { LiveSubscription } from "../data/live-client";
import type { PublicationRef } from "../data/publications";
import {
  getViewSandbox,
  prepareViewSandbox,
  reportViewSandboxReader,
  startViewSandbox,
} from "../data/view-sandboxes";
import type {
  ViewSandbox,
  ViewSandboxPreparation,
} from "../data/view-sandboxes";

import { liveScreensKey } from "./live-screen-access";
import type { LiveScreens } from "./live-screens";
import {
  needsResume,
  readIntervalMs,
  refusedStage,
  startsOrRuns,
  viewSandboxStage,
} from "./view-sandbox";
import type { LiveScreensVisit, ViewSandboxStage } from "./view-sandbox";

/** What one visit to a reference's view sandbox needs from the address. */
export interface ViewSandboxVisit {
  projectId: string;
  reference: PublicationRef;
  /** The pinned commit, or null when the visit has no known commit yet. */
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
  /** Whose live screens the stage shows; absent for a background start. */
  liveScreens?: LiveScreens;
  /** Prepare the observed head behind stored screens without resuming it. */
  background?: boolean;
}

const starting: ViewSandboxStage = { kind: "starting" };

/**
 * Start a reference's view sandbox when the stage chooses it, and follow it:
 * on its live notices, and without a socket every 3 seconds while it starts
 * and every 60 seconds otherwise, from a visible tab. With a socket the reads
 * go on until the viewer shows the live screens. A paused sandbox is
 * resumed through the start route, and a lost one shows the failed card,
 * whose Try again starts it again. The card of a refused start or resume stays
 * until Try again, or until a read finds that the sandbox starts or runs.
 * Live screens over stored screens that the reader saw and that stop resume
 * only through Try again. A project whose repository is not connected shows
 * the repository card without a start.
 */
export function useViewSandbox(visit: ViewSandboxVisit | undefined): {
  stage: ViewSandboxStage;
  retry: () => void;
  headSha?: string;
  outcome?: ViewSandboxPreparation["outcome"];
} {
  const [attempt, setAttempt] = useState(0);
  const [held, setHeld] = useState<{
    key: string;
    stage: ViewSandboxStage;
    headSha?: string;
    outcome?: ViewSandboxPreparation["outcome"];
  }>();
  const projectId = visit?.projectId;
  const ref = visit?.reference;
  const commit = visit?.commit ?? null;
  const connected = visit?.repositoryConnected ?? true;
  const noticed = visit?.noticed ?? false;
  const stored = visit?.stored ?? false;
  const liveScreens = visit?.liveScreens;
  const background = visit?.background ?? false;
  const key =
    ref === undefined
      ? ""
      : JSON.stringify([
          projectId,
          ref.kind,
          ref.kind === "branch" ? ref.name : ref.number,
          commit,
          attempt,
          stored,
          background,
        ]);
  const reference = useRef(ref);
  reference.current = ref;
  const notices = useRef<LiveSubscription>(undefined);

  useEffect(() => {
    const visited = reference.current;
    if (projectId === undefined || visited === undefined || !connected) return;
    if (typeof document === "undefined") return;
    const project: string = projectId;
    const shownRef: PublicationRef = visited;
    let shown: ViewSandboxStage = starting;
    let headSha: string | undefined;
    let outcome: ViewSandboxPreparation["outcome"] | undefined;
    let id: string | undefined;
    let sandbox: string | undefined;
    let link: ViewSandbox["sandbox"]["link"] = null;
    let refused = false;
    let progress: LiveScreensVisit = "opening";
    let stopped = false;
    let reading = false;
    let queued = false;
    let socket = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visible = () => document.visibilityState === "visible";
    const show = (stage: ViewSandboxStage) => {
      shown = stage;
      if (!stopped) setHeld({ key, stage, headSha, outcome });
    };

    /**
     * Whether the reader sees the live screens, also those of earlier reads. A
     * background start shows none, so its ready answer counts.
     */
    const installed = () =>
      shown.kind === "live" && (liveScreens?.shows(sandbox) ?? true);

    function seen() {
      if (installed()) progress = "shown";
    }

    function schedule() {
      clearTimeout(timer);
      if (stopped || reading || !visible()) return;
      if (id === undefined) {
        if (outcome === "waiting" || outcome === "failed")
          timer = setTimeout(() => void start(), 60_000);
        return;
      }
      if (shown.kind === "failed" && !refused && progress !== "stopped") return;
      if (socket && installed()) return;
      timer = setTimeout(() => void read(), readIntervalMs(shown));
    }

    /**
     * Apply one answer of the start or of a read. A read that finds the
     * sandbox paused resumes it through the start route; a start that
     * answers paused waits for the next read rather than start again. A
     * refusal of the last start stays over each read that finds no start. Live
     * screens that stopped over stored screens stay failed until serve is
     * ready; a lost sandbox never comes back at its ID, so no timed read
     * follows it. A notice that comes meanwhile gets one read after it.
     */
    async function settle(
      load: () => Promise<ViewSandbox | ViewSandboxPreparation>,
      started: boolean,
    ) {
      reading = true;
      if (!started) queued = false;
      try {
        const answer = await load();
        if (stopped) return;
        if ("outcome" in answer) {
          outcome = answer.outcome;
          if (answer.outcome !== "sandbox") {
            show(starting);
            return;
          }
        }
        const record = "outcome" in answer ? answer.sandbox : answer;
        id = record.id;
        link = record.sandbox.link;
        sandbox = liveScreensKey({ viewSandboxId: id });
        liveScreens?.retry.read(sandbox, link?.online === true);
        headSha = record.headSha ?? headSha;
        refused = refused && !started && !startsOrRuns(record);
        if (refused) return;
        show(viewSandboxStage(record, shown, stored ? progress : undefined));
        seen();
        if (record.sandbox.state === "lost") progress = "opening";
        else if (stored && shown.kind === "failed") progress = "stopped";
      } catch (caught) {
        if (stopped) return;
        if (started) {
          refused = true;
          if (background) outcome = "failed";
          show(refusedStage(caught));
        }
      } finally {
        reading = false;
        if (!stopped && !started && !background && needsResume(shown))
          void start();
        else if (queued) void read();
        else schedule();
      }
    }

    function start() {
      if (stopped || reading) return;
      if (!background)
        return settle(() => startViewSandbox(project, shownRef, commit), true);
      if (commit === null || !visible()) return;
      const head = commit;
      return settle(() => prepareViewSandbox(project, shownRef, head), true);
    }

    function read() {
      if (stopped || id === undefined || !visible()) return;
      queued = reading;
      if (reading) return;
      const viewSandboxId = id;
      return settle(() => getViewSandbox(project, viewSandboxId), false);
    }

    notices.current = {
      kinds: ["view-sandbox", "connect-link"],
      onNotice(notice) {
        if (
          (notice.kind === "view-sandbox" && notice.id === id) ||
          (notice.kind === "connect-link" && (!link || notice.id === link.id))
        )
          void read();
      },
      onResync: () => void read(),
      onState(state) {
        socket = state === "up";
        schedule();
      },
    };
    const visibilityChanged = () => {
      if (!visible()) return;
      if (id !== undefined) void read();
      else if (background && outcome !== "ready" && outcome !== "stale")
        void start();
    };
    const unwatch = liveScreens?.watch(() => {
      seen();
      schedule();
    });
    document.addEventListener("visibilitychange", visibilityChanged);
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      unwatch?.();
      document.removeEventListener("visibilitychange", visibilityChanged);
      notices.current = undefined;
    };
  }, [key, projectId, connected, commit, stored, liveScreens, background]);
  useEffect(() => {
    const subscription = notices.current;
    if (!noticed || projectId === undefined || !subscription) return;
    const leave = liveClient.subscribe(projectId, subscription);
    return () => {
      leave();
      subscription.onState?.("down");
    };
  }, [key, projectId, connected, noticed]);

  const stage: ViewSandboxStage = !connected
    ? { kind: "repository" }
    : held?.key === key
      ? held.stage
      : starting;
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return {
    stage,
    retry,
    headSha: held?.key === key ? held.headSha : undefined,
    outcome: held?.key === key ? held.outcome : undefined,
  };
}

/** Report the installed sandbox, not a candidate or a background start. */
export function useViewSandboxReader(
  projectId: string,
  liveId: string | undefined,
): void {
  useEffect(() => {
    if (liveId === undefined) return;
    return watchAgentBranchReader({
      projectId,
      branchId: liveId,
      report: reportViewSandboxReader,
      schedule: browserSchedule,
    });
  }, [projectId, liveId]);
}
