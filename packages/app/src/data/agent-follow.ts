import type { AgentBranchCreated, getAgentBranch } from "./agent-branches";
import { followAgentEvents } from "./agent-events";
import {
  agentReadError,
  initialAgentFollowState,
  selectedAgentSession,
  settledAgentLog,
  withNewAgentSession,
  withUpdatedAgentSession,
} from "./agent-follow-state";
import type {
  AgentFollowState,
  AgentFollowWrite,
  AgentTab,
} from "./agent-follow-state";
import { readAgentSessionList } from "./agent-sessions";
import type {
  AgentSession,
  AgentSessionPage,
  listAgentSessions,
  listAgentSessionEvents,
} from "./agent-sessions";
import { createRequestSequence } from "./request-sequence";

export interface AgentFollowReads {
  getAgentBranch: typeof getAgentBranch;
  listAgentSessions: typeof listAgentSessions;
  listAgentSessionEvents: typeof listAgentSessionEvents;
}

export interface AgentFollowInput {
  projectId: string;
  branchName: string;
  tab: AgentTab;
  initial?: AgentBranchCreated;
  reads: AgentFollowReads;
  visible: () => boolean;
  show: (state: AgentFollowState) => void;
}

/** Own the branch, session list and selected log for one shown branch name. */
export function followAgentBranch(input: AgentFollowInput) {
  const { projectId, branchName, reads, visible, show } = input;
  const requests = createRequestSequence();
  const sessionsOnBranch = new Set<string>();
  let view = initialAgentFollowState(projectId, branchName, input.initial);
  let tab = input.tab;
  let log:
    | { sessionId: string; follow: ReturnType<typeof followAgentEvents> }
    | undefined;
  let stopped = false;

  if (view.sessions.status === "ready") remember(view.sessions.value);

  function publish(patch: Partial<AgentFollowState> = {}) {
    const events =
      log && log.sessionId === selectedAgentSession(tab)
        ? { sessionId: log.sessionId, state: log.follow.state() }
        : undefined;
    view = { ...view, ...patch, events };
    show(view);
  }

  function selectLog() {
    const sessionId = selectedAgentSession(tab);
    if (sessionId === undefined || log?.sessionId === sessionId) return;
    log = {
      sessionId,
      follow: followAgentEvents(
        (after) =>
          reads.listAgentSessionEvents(projectId, sessionId, { after }),
        () => publish(),
      ),
    };
  }

  function remember(items: readonly AgentSession[]) {
    for (const session of items) sessionsOnBranch.add(session.id);
  }

  async function readBranch(branchId: string, current: () => boolean) {
    try {
      const value = await reads.getAgentBranch(projectId, branchId);
      if (current()) publish({ branch: { status: "ready", value } });
    } catch (caught) {
      if (current()) publish({ branch: agentReadError(view.branch, caught) });
    }
  }

  async function readSessions(
    first: AgentSessionPage | undefined,
    current: () => boolean,
  ) {
    try {
      const sessions = await readAgentSessionList(
        (cursor) => reads.listAgentSessions(projectId, branchName, { cursor }),
        current,
        first,
      );
      if (sessions && current()) {
        remember(sessions);
        publish({ sessions: { status: "ready", value: sessions } });
        return sessions;
      }
    } catch (caught) {
      if (current())
        publish({ sessions: agentReadError(view.sessions, caught) });
    }
  }

  function readEvents(current: () => boolean) {
    if (
      log &&
      sessionsOnBranch.has(log.sessionId) &&
      log.sessionId === selectedAgentSession(tab)
    )
      return log.follow.read(current);
  }

  async function readTab(
    first: AgentSessionPage | undefined,
    current: () => boolean,
  ) {
    const events = readEvents(current);
    const list = readSessions(first, current);
    const [sessions, read] = await Promise.all([list, events]);
    const complete = events ? read : current() && (await readEvents(current));
    const settled = complete && log && settledAgentLog(sessions, log);
    if (settled && current()) publish({ settled });
  }

  async function read(): Promise<void> {
    if (stopped || !visible()) return;
    const applies = requests.next();
    const current = () => applies() && visible();
    // While the tab is closed, a read finds and reads the branch only; while
    // it is open, it also reads the session list and the shown session's log.
    const full = tab.kind === "open";
    let branchId = view.branchId;
    let first: AgentSessionPage | undefined;
    if (branchId === undefined) {
      try {
        first = await reads.listAgentSessions(
          projectId,
          branchName,
          full ? undefined : { limit: 1 },
        );
      } catch (caught) {
        if (current()) {
          publish({
            branch: agentReadError(view.branch, caught),
            sessions: full
              ? agentReadError(view.sessions, caught)
              : view.sessions,
          });
        }
        return;
      }
      if (!current()) return;
      branchId = first.items[0]?.agentBranchId;
      if (branchId === undefined) {
        publish({
          branch: { status: "ready", value: null },
          sessions: full ? { status: "ready", value: [] } : view.sessions,
        });
        return;
      }
      remember(first.items);
      publish({ branchId, branch: { status: "loading" } });
    }

    if (!current()) return;
    const branch = readBranch(branchId, current);
    await Promise.all([branch, full ? readTab(first, current) : undefined]);
  }

  function belongs(session: AgentSession) {
    return (
      session.projectId === projectId &&
      (view.branchId === undefined
        ? session.branch === branchName
        : session.agentBranchId === view.branchId)
    );
  }

  function apply(write: AgentFollowWrite): boolean {
    if (stopped) return false;
    switch (write.kind) {
      case "start": {
        const next = initialAgentFollowState(
          projectId,
          branchName,
          write.answer,
        );
        if (
          next.branchId === undefined ||
          (view.branchId !== undefined && next.branchId !== view.branchId)
        )
          return false;
        requests.invalidate();
        remember([write.answer.session]);
        publish({
          ...next,
          sessions: withNewAgentSession(view.sessions, write.answer.session),
        });
        return true;
      }
      case "session": {
        if (!belongs(write.session)) return false;
        requests.invalidate();
        remember([write.session]);
        publish({
          branchId: write.session.agentBranchId,
          sessions: withNewAgentSession(view.sessions, write.session),
        });
        return true;
      }
      case "pull-request": {
        const branch =
          view.branch.status === "ready" ? view.branch.value : undefined;
        if (write.branchId !== view.branchId) return false;
        requests.invalidate();
        if (branch)
          publish({
            branch: {
              status: "ready",
              value: { ...branch, pullRequest: write.pullRequest },
            },
          });
        return true;
      }
      case "message":
      case "hidden":
      case "stop":
        if (!sessionsOnBranch.has(write.sessionId)) return false;
        requests.invalidate();
        if (write.kind === "message") {
          if (log?.sessionId === write.sessionId) log.follow.apply(write.event);
          publish({
            sessions: withUpdatedAgentSession(
              view.sessions,
              write.sessionId,
              (session) => ({
                ...session,
                lastSequence: Math.max(
                  session.lastSequence,
                  write.event.sequence,
                ),
              }),
            ),
          });
        }
        if (write.kind === "hidden") {
          publish({
            sessions: withUpdatedAgentSession(
              view.sessions,
              write.sessionId,
              (session) => ({
                ...session,
                hidden: write.hidden,
              }),
            ),
          });
        }
        return true;
    }
  }

  selectLog();
  publish();

  return {
    read,
    apply,
    state: () => view,
    hasSession: (sessionId: string) => sessionsOnBranch.has(sessionId),
    identifySession(session: AgentSession): boolean {
      if (!belongs(session)) return false;
      remember([session]);
      return true;
    },
    select(next: AgentTab): boolean {
      if (
        stopped ||
        (tab.kind === next.kind &&
          selectedAgentSession(tab) === selectedAgentSession(next))
      )
        return false;
      tab = next;
      requests.invalidate();
      selectLog();
      publish({ settled: undefined });
      return true;
    },
    stop() {
      stopped = true;
      requests.invalidate();
    },
  };
}
