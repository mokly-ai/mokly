import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { configurationRefreshMs } from "../../../data/configuration-refresh";
import { agentTabId } from "../../../viewer/agent/tab-id";
import type { ViewerAgent } from "../../../viewer/agent/use-viewer-agent";
import { canWake } from "../../../viewer/cloud-machine";
import {
  agentBranch,
  agentSchedule,
  agentSession,
  configuration,
} from "../../data/agent-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { building, owner } from "../stage-view-fixtures";

import { fieldText, reduceMotion, refused } from "./own-session";

/*
 * A send that the API refuses as paused, on the complete path of each of the
 * viewer's two surfaces that send: the page's configuration, the viewer's
 * agent state, then the Agent tab's composer or the New thread box. The
 * API holds each configuration read until the test answers it. Expo Router
 * resolves to the press doubles, and `@mokly/ui`, which exports only its ES
 * modules, to them.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

const branch = agentBranch();
const session = agentSession({
  id: "own",
  title: "Hero",
  starter: { id: signedIn.user.id, name: "Person" },
});
const page = (...items: unknown[]) =>
  Response.json({ items, nextCursor: null });

/** Answer the viewer's reads, hold its configuration reads, and refuse sends. */
function pausedApi(t: TestContext) {
  const held: ((answer: Response) => void)[] = [];
  const sends: string[] = [];
  const mock: Middleware = {
    onRequest({ request, schemaPath }) {
      switch (request.method + " " + schemaPath) {
        case "GET /v1/configuration":
          return new Promise<Response>((answer) => held.push(answer));
        case "GET /v1/projects/{projectId}/agent-sessions":
          return page(session);
        case "GET /v1/projects/{projectId}/agent-branches/{branchId}":
          return Response.json(branch);
        case "POST /v1/projects/{projectId}/threads":
        case "POST /v1/projects/{projectId}/agent-sessions/{sessionId}/messages":
          sends.push(schemaPath);
          return refused("agent-messages-paused");
        default:
          return page();
      }
    },
  };
  api.use(mock);
  setCsrfToken("test-token");
  t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => undefined });
  });
  t.after(() => {
    cleanup();
    api.eject(mock);
    setCsrfToken("");
  });
  return {
    sends,
    /** Answer the one configuration read that runs. */
    async land(answer: Response) {
      await act(setImmediate);
      assert.equal(held.length, 1, "one configuration read runs");
      await act(async () => {
        held.shift()?.(answer);
        await setImmediate();
      });
    },
  };
}

/** Draw one surface of the viewer, and give what its reader sees and does. */
async function drawn(
  t: TestContext,
  surface: { box: boolean; send: string; field: string },
) {
  reduceMotion(t);
  const server = pausedApi(t);
  const browser = agentSchedule();
  const { useViewerAgent } =
    await import("../../../viewer/agent/use-viewer-agent");
  const { NewThreadHost } =
    await import("../../../screens/viewer/new-thread-host");
  const nothing = () => undefined;
  const viewed = {
    project: building,
    publicationRef: { kind: "branch", name: branch.name },
    publication: undefined,
  } as const;
  const panel = {
    tab: agentTabId,
    choose: nothing,
    handle: () => null,
    shown: true,
    viewerRef: nothing,
  };
  const projectRead = { writeSpent: nothing, recheck: nothing };
  const box = {
    open: true,
    kept: undefined,
    show: nothing,
    close: nothing,
    closeCreated: () => true,
    keep: nothing,
  };
  const seen: { agent?: ViewerAgent } = {};
  function Viewer() {
    const agent = useViewerAgent({
      ...viewed,
      branch: branch.name,
      branchReading: false,
      threaded: true,
      onNewThread: nothing,
      session: signedIn,
      projectRead,
      workspace: owner,
      onRetryWorkspace: nothing,
      panel,
      openSettings: nothing,
    });
    seen.agent = agent;
    if (!surface.box) return agent.hostTab?.content;
    return createElement(NewThreadHost, {
      project: building,
      box,
      agent,
      readerId: signedIn.user.id,
      onCreated: nothing,
      openSettings: nothing,
    });
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        schedule: { ...browser.schedule, now: () => 0 },
        children: createElement(Viewer),
      }),
    }),
  );
  // Each failure text that the surface draws, also one that goes at once.
  const alerts: string[] = [];
  const watch = new MutationObserver((changes) => {
    for (const node of changes.flatMap((change) => [...change.addedNodes])) {
      if (!(node instanceof Element)) continue;
      const drawn = [node, ...node.querySelectorAll("*")];
      for (const one of drawn)
        if (one.getAttribute("role") === "alert")
          alerts.push(one.textContent ?? "");
    }
  });
  watch.observe(document.body, { childList: true, subtree: true });
  t.after(() => watch.disconnect());
  await server.land(Response.json(configuration()));
  const field = await screen.findByRole(
    "textbox",
    { name: surface.field },
    { timeout: 10_000 },
  );
  fireEvent.change(field, { target: { value: "Make the hero wider" } });
  return {
    ...server,
    async pressEnter() {
      await act(async () => {
        fireEvent.keyDown(field, { key: "Enter" });
        await setImmediate();
      });
    },
    /** The open tab reads the answer again, at its slow interval. */
    readAgain: () => act(async () => browser.tick(configurationRefreshMs)),
    shown: () => ({
      lines: [...document.querySelectorAll(".mbk-agent-line")].map(
        (line) => line.textContent,
      ),
      sendOff:
        screen.getByTestId(surface.send).getAttribute("aria-disabled") ===
        "true",
      field: fieldText(surface.field),
      alerts: [...alerts],
      wakes: seen.agent && canWake(seen.agent),
    }),
  };
}

/** A read of the configuration that the API could not answer. */
const unavailable = () => refused("unavailable");
const open = {
  lines: [],
  sendOff: false,
  field: "Make the hero wider",
  alerts: [] as string[],
  wakes: true,
};
const paused = {
  ...open,
  lines: ["Agent messages are paused for now"],
  sendOff: true,
  wakes: false,
};

// Catches a line that a refusal shows while its control stays on, and one that
// stays after a newer answer says that messages are on.
for (const [name, surface] of [
  [
    "the Agent tab's composer",
    { box: false, send: "agent-send", field: "Message Claude" },
  ],
  [
    "the New thread box",
    {
      box: true,
      send: "new-thread-create",
      field: "Message Claude (optional)",
    },
  ],
] as const)
  test(`in ${name}, a send that was refused as paused shows the line and turns its button and Enter off until a newer answer says that messages are on`, async (t) => {
    const viewer = await drawn(t, surface);
    assert.deepEqual(viewer.shown(), open);

    await viewer.pressEnter();
    assert.deepEqual(viewer.shown(), paused, "after the refusal");
    await viewer.land(unavailable());
    assert.deepEqual(viewer.shown(), paused, "after the failed read");
    await viewer.pressEnter();
    assert.equal(viewer.sends.length, 1, "Enter sends nothing");

    await viewer.readAgain();
    await viewer.land(Response.json(configuration()));
    assert.deepEqual(viewer.shown(), open, "after the newer answer");
    await viewer.pressEnter();
    assert.equal(viewer.sends.length, 2, "Enter sends again");
  });
