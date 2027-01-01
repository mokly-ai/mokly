import "../../dom";

import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement, useState } from "react";

import { api, setCsrfToken } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type {
  AgentSession,
  AgentSessionEvent,
} from "../../../data/agent-sessions";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import type { SessionState } from "../../../session/context";
import { KeptRetriesScope } from "../../../viewer/agent/kept-retries";
import { agentTabId } from "../../../viewer/agent/tab-id";
import {
  agentBranch,
  agentMessage,
  agentSession,
  configuration,
} from "../../data/agent-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { building, owner } from "../stage-view-fixtures";

import { fieldText, reduceMotion, refused } from "./own-session";

/*
 * The Agent tab of a reader who moves between branches, in one viewer or from
 * thread to thread, where each thread has a viewer of its own, over an API that
 * keeps the sessions of each branch and holds each message and each start until
 * the test answers it. A test file calls `registerViewerModules` before it draws
 * the tab.
 */

/** A session that the API holds, with its log. */
interface Held {
  session: AgentSession;
  events: AgentSessionEvent[];
}

/** A session of the reader with a title, which its tab shows. */
export function ownSession(
  title: string,
  events: AgentSessionEvent[] = [],
): Held {
  const starter = { id: signedIn.user.id, name: "Jo" };
  const session = agentSession({ id: title, title, starter });
  return { session: { ...session, lastSequence: events.length }, events };
}

/** Draw the tab on the first branch. A branch without sessions has no agent branch. */
export async function branchesTab(
  t: TestContext,
  branches: Record<string, Held[]>,
) {
  reduceMotion(t);
  const made = (name: string) =>
    agentBranch({ id: "made-" + name, name, projectId: building.id });
  const held = Object.values(branches).flat();
  const add = (name: string, one: Held) => {
    const { id: agentBranchId, projectId } = made(name);
    const place = { agentBranchId, projectId, branch: name };
    one.session = { ...one.session, ...place };
    if (!branches[name]?.includes(one))
      branches[name] = [one, ...(branches[name] ?? [])];
    if (!held.includes(one)) held.push(one);
    return one.session;
  };
  for (const [name, own] of Object.entries(branches))
    for (const one of own) add(name, one);

  /** The writes that wait: what Mokly does with each one, and its answer. */
  const waiting: {
    does: () => Response;
    done?: Response;
    answer: (response: Response) => void;
  }[] = [];
  const sent: string[] = [];
  let [logFails, mounts] = [false, 0];
  const write = (text: string, does: () => unknown) => {
    sent.push(text);
    return new Promise<Response>((answer) =>
      waiting.push({
        does: () => Response.json(does(), { status: 201 }),
        answer,
      }),
    );
  };
  const page = (items: unknown[]) => Response.json({ items, nextCursor: null });
  const mock: Middleware = {
    async onRequest({ request, schemaPath, params }) {
      const { branchId, sessionId } = params.path ?? {};
      const one = held.find(({ session }) => session.id === sessionId);
      const name = String(branchId).replace("made-", "");
      switch (
        request.method +
        " " +
        schemaPath.replace("/v1/projects/{projectId}", "")
      ) {
        case "GET /v1/configuration":
          return Response.json(configuration());
        case "GET /agent-sessions": {
          const own = branches[String(params.query?.["branch"])] ?? [];
          return page(own.map(({ session }) => session));
        }
        case "GET /agent-branches/{branchId}":
          return Response.json(made(name));
        case "GET /agent-sessions/{sessionId}/events": {
          if (logFails) return refused("unavailable");
          const after = Number(params.query?.["after"] ?? 0);
          return page(
            (one?.events ?? []).filter(({ sequence }) => sequence > after),
          );
        }
        case "POST /agent-sessions/{sessionId}/messages": {
          const { body } = (await request.clone().json()) as { body: string };
          return write(body, () => {
            const sequence = (one?.events.length ?? 0) + 1;
            const event = { ...agentMessage(sequence), body };
            one?.events.push(event);
            if (one) one.session = { ...one.session, lastSequence: sequence };
            return event;
          });
        }
        case "POST /agent-branches/{branchId}/sessions":
        case "POST /agent-branches": {
          const { message, branch = name } = (await request.clone().json()) as {
            message: string;
            branch?: string;
          };
          const starts = branchId === undefined;
          return write(message, () => {
            const session = add(branch, ownSession(message));
            return starts ? { branch: made(branch), session } : session;
          });
        }
        default:
          return page([]);
      }
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(mock);
    setCsrfToken("");
  });

  const { useViewerAgent } =
    await import("../../../viewer/agent/use-viewer-agent");
  const nothing = () => undefined;
  const project = building;
  const fixed = {
    project,
    publicationRef: undefined,
    publication: undefined,
    branchReading: false,
    threaded: true,
    onNewThread: nothing,
    session: signedIn,
    projectRead: { writeSpent: nothing, recheck: nothing },
    workspace: owner,
    onRetryWorkspace: nothing,
    panel: {
      tab: agentTabId,
      choose: nothing,
      handle: () => null,
      shown: true,
      viewerRef: nothing,
    },
    openSettings: nothing,
  };
  let move: (branch: string) => void = nothing;
  function Viewer({ first }: { first: string }) {
    const [branch, setBranch] = useState(first);
    move = setBranch;
    return useViewerAgent({ ...fixed, branch }).hostTab?.content;
  }
  let press: (branch: string) => void = nothing;
  let setSession: (session: SessionState) => void = nothing;
  /** The app's frame, which stays while a thread replaces the viewer. */
  function Frame() {
    const [thread, setThread] = useState({
      first: Object.keys(branches)[0]!,
      key: 0,
    });
    const [session, set] = useState<SessionState>({ status: "loading" });
    press = (first) => setThread(({ key }) => ({ first, key: key + 1 }));
    setSession = set;
    return createElement(KeptRetriesScope, {
      session,
      children: createElement(Viewer, thread),
    });
  }
  const settle = (work: () => unknown) =>
    act(async () => {
      await work();
      for (let turn = 0; turn < 4; turn += 1) await setImmediate();
    });
  const app = (key: number) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        children: createElement(Frame, { key }),
      }),
    });
  const { rerender } = render(app(0));
  const signIn = (id: string | undefined) =>
    settle(() =>
      setSession(
        id === undefined
          ? { status: "signed-out" }
          : {
              status: "signed-in",
              session: { ...signedIn, user: { ...signedIn.user, id } },
            },
      ),
    );
  // A sign-out forgets what an earlier test of the file kept.
  await signIn(undefined);
  await signIn(signedIn.user.id);
  const row = () =>
    screen
      .queryAllByRole("listitem")
      .map((item) => item.querySelector("button"))
      .filter((button) => button !== null);
  const field = () => screen.queryByRole("textbox", { name: "Message Claude" });
  const click = (button: Element | null | undefined) =>
    settle(() => button && fireEvent.click(button));
  return {
    sent,
    waits: () => waiting.length,
    /** The viewer shows these branches, one after the other. */
    go: async (...names: string[]) => {
      for (const name of names) await settle(() => move(name));
    },
    /** The reader opens the threads of these branches, one after the other. */
    openThreads: async (...names: string[]) => {
      for (const name of names) await settle(() => press(name));
    },
    /** These readers sign in, one after the other, or nobody does. */
    signIn: async (...readers: (string | undefined)[]) => {
      for (const reader of readers) await signIn(reader);
    },
    /** The browser's Back mounts the app again, which reads its session. */
    goBack: async () => {
      await settle(() => rerender(app((mounts += 1))));
      await signIn(signedIn.user.id);
    },
    choose: (title: string) =>
      click(row().find(({ textContent }) => textContent === title)),
    openDraft: () =>
      click(screen.queryByRole("button", { name: "New session" })),
    /** Press Try again under the failed turn of the log. */
    retryTurn: () =>
      click(screen.queryAllByRole("button", { name: "Try again" })[0]),
    /** Write a message in the field, unless a send holds it. */
    async write(value: string) {
      const target = field();
      if (target instanceof HTMLTextAreaElement && !target.readOnly)
        await settle(() => fireEvent.change(target, { target: { value } }));
    },
    send: () => click(screen.queryByTestId("agent-send")),
    /** Mokly does the oldest write that waits, and its answer waits on. */
    does() {
      const [write] = waiting;
      if (write) write.done ??= write.does();
    },
    take: () =>
      settle(() => {
        const write = waiting.shift();
        write?.answer(write.done ?? write.does());
      }),
    refuse: (reason: ApiReason) =>
      settle(() => waiting.shift()?.answer(refused(reason))),
    /** Mokly refuses each read of a log from now on, or answers it again. */
    failLog: (fails: boolean) => {
      logFails = fails;
    },
    /** Another start of the reader, which the next read finds. */
    add,
    /** The tab reads the branch again. */
    read: () =>
      settle(() => document.dispatchEvent(new Event("visibilitychange"))),
    /** The tabs, the shown one, and its field and its Send. */
    shown: () => ({
      tabs: row().map(({ textContent }) => textContent),
      current: row().find((tab) => tab.hasAttribute("aria-current"))
        ?.textContent,
      text: field() ? fieldText() : undefined,
      send: screen.queryByTestId("agent-send")?.getAttribute("aria-label"),
    }),
  };
}
