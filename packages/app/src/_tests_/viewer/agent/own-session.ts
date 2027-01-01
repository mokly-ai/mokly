import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen } from "@testing-library/react";
import type { DetachedWindowAPI } from "happy-dom";
import type { Middleware } from "openapi-fetch";
import { createElement, useState } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type { Configuration } from "../../../api/types";
import type { AgentFollowState } from "../../../data/agent-follow-state";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../../data/agent-sessions";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { configurationRefreshMs } from "../../../data/configuration-refresh";
import { agentView } from "../../../viewer/agent/state";
import type { Spent } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import { apiFailure } from "../../api-responses";
import {
  agentBranch,
  agentMessage,
  agentSchedule,
  agentSession,
  configuration,
} from "../../data/agent-fixtures";
import { carried } from "../../error-data-fixtures";
import { project } from "../stage-view-fixtures";

import { noContext } from "./context-fixture";
import { failedTurn, reader } from "./failed-turn-fixture";
import { madeBranch } from "./made-branch-fixture";

/*
 * The Agent tab on the reader's own session after a failed turn, in a DOM,
 * with the tab's own state and its one write, and an API that holds each
 * request until the test answers it. A test file that draws the tab first
 * resolves Expo Router and `@mokly/ui` as `failed-turn.test.ts` does.
 */

declare const happyDOM: DetachedWindowAPI;

/**
 * The reader asks for reduced motion, so the spinner of a busy Send stands
 * still: an act does not end while a spinner moves on every frame, and a
 * send that waits for an answer keeps its Send busy.
 */
export function reduceMotion(t: TestContext): void {
  const device = happyDOM.settings.device;
  const before = device.prefersReducedMotion;
  device.prefersReducedMotion = "reduce";
  t.after(() => {
    device.prefersReducedMotion = before;
  });
}

/** Hold every request until the test answers it, oldest first. */
export function heldApi(t: TestContext) {
  const requests: Request[] = [];
  const answers: ((response: Response) => void)[] = [];
  const waiting: (() => void)[] = [];
  const mock: Middleware = {
    onRequest({ request }) {
      requests.push(request);
      for (const wake of waiting.splice(0)) wake();
      return new Promise<Response>((resolve) => answers.push(resolve));
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });
  return {
    requests,
    /** Answer the oldest request that waits. */
    answer: (response: Response) => answers.shift()?.(response),
    /** Wait until `count` requests came, or 10 seconds passed. */
    async arrived(count: number) {
      const deadline = Date.now() + 10_000;
      while (requests.length < count && Date.now() < deadline)
        await new Promise<void>((wake) => {
          const timer = setTimeout(wake, deadline - Date.now());
          waiting.push(() => {
            clearTimeout(timer);
            wake();
          });
        });
    },
  };
}

/** The message route takes a message. */
export function accepted(sequence: number): Response {
  return Response.json(agentMessage(sequence), { status: 201 });
}

/** Mokly is busy, which the same send can pass later. */
export function busy(): Response {
  return Response.json(
    {
      error: {
        code: "unavailable",
        reason: "unavailable",
        message: "Busy",
        request_id: "req_retry_refused",
      },
    },
    { status: 503 },
  );
}

/** Mokly refuses a message for `reason`, with the data that it carries. */
export function refused(reason: ApiReason): Response {
  const { status, body } = apiFailure(reason);
  const { error } = JSON.parse(body) as { error: object };
  const data = (carried as Partial<Record<ApiReason, unknown>>)[reason];
  return Response.json({ error: { ...error, data } }, { status });
}

/** What changes around the tab after it drew, as the viewer hears it. */
export interface OwnSession {
  /** The operator pauses agent messages or not, and the page reads it. */
  pause: (paused: boolean) => Promise<void>;
  /** The project read finds sandbox time again. */
  timeBack: () => void;
  /** The settings close over the no-login notice, which forgets the refusal. */
  settingsClosed: () => void;
}

/**
 * The Agent tab on the reader's own session, whose log holds the failed
 * turn or `events`, with the tab's own state and its one write, as the viewer
 * gives them. `others` are the older sessions of the branch. The page's configuration stands around it, whose reads reach no
 * API: the first says that messages are on, and each later one fails until
 * `pause` says what the operator set.
 */
export async function drawOwnSession(
  activity: AgentSession["activity"] = "idle",
  events: AgentSessionEvent[] = failedTurn("agent_failed"),
  others: readonly AgentSession[] = [],
): Promise<OwnSession> {
  const { AgentPanel } = await import("../../../viewer/agent-panel");
  const own = agentSession({
    id: "own",
    title: "Hero",
    starter: reader,
    activity,
  });
  const running = { state: "running", step: null, link: null } as const;
  const follow: AgentFollowState = {
    branchId: "made-branch",
    branch: { status: "ready", value: agentBranch({ sandbox: running }) },
    sessions: { status: "ready", value: [own, ...others] },
    events: {
      sessionId: own.id,
      state: { status: "ready", value: events },
    },
    settled: { session: own, events },
  };
  const nothing = () => undefined;
  let answer: Configuration | undefined = configuration();
  const browser = agentSchedule();
  const around: OwnSession = {
    pause: (paused) =>
      act(async () => {
        answer = configuration({ agentMessages: !paused });
        browser.tick(configurationRefreshMs);
      }),
    timeBack: nothing,
    settingsClosed: nothing,
  };
  function Tab() {
    const [spent, setSpent] = useState<Spent | null>(null);
    const access = {
      kind: "can-start",
      owner: false,
      signInRequired: false,
      spent,
    } as const;
    const tab = useAgentTab({
      projectId: project.id,
      branchName: "jo/london-1234",
      branchId: "made-branch",
      apply: nothing,
      onStarted: nothing,
      onSpent: setSpent,
      context: noContext,
      follow,
    });
    around.timeBack = () => act(() => setSpent(null));
    around.settingsClosed = () => act(() => tab.forgetNoLogin());
    return createElement(AgentPanel, {
      project,
      readerId: reader.id,
      access,
      view: agentView({
        access,
        follow,
        shown: madeBranch,
        readerId: reader.id,
        choice: tab.choice,
        refusals: tab.refusals,
      }),
      follow,
      apply: nothing,
      refresh: nothing,
      onRetryWorkspace: nothing,
      onRetryListed: nothing,
      onNewThread: nothing,
      tab,
      field: { current: null },
      exits: {
        openBilling: nothing,
        openAgents: nothing,
        recheckSpent: nothing,
      },
    });
  }
  const readAnswer = async () => {
    if (!answer) throw new Error("The configuration read failed.");
    return answer;
  };
  const schedule = { ...browser.schedule, now: () => 0 };
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        readAnswer,
        schedule,
        children: createElement(Tab),
      }),
    }),
  );
  await act(async () => undefined);
  answer = undefined;
  return around;
}

/** The text of the composer's message field. */
export function fieldText(name = "Message Claude"): string | undefined {
  const field = screen.getByRole("textbox", { name });
  return field instanceof HTMLTextAreaElement ? field.value : undefined;
}

/** The bodies of the requests, in the order that they came. */
export function bodies(requests: readonly Request[]): Promise<unknown[]> {
  return Promise.all(
    requests.map((request): Promise<unknown> => request.clone().json()),
  );
}
