import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { FootPlace } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import { useMessageContext } from "../../../viewer/agent/use-message-context";
import {
  agentMessage,
  agentRequests,
  agentSession,
} from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";

/*
 * The stage's context through the Agent tab's sends: each send gives the
 * context of the chip, Remove leaves it out of one message, and a new
 * selection or another entry brings the chip back.
 */

const home = {
  screenPath: "screens/home",
  viewport: "desktop",
  colorScheme: "light",
} as const;
const homeView = {
  view: { zoom: 1, frame: home, x: 0, y: 0, names: { screen: "Home" } },
  reader: false,
};
const homeContext = {
  branch: "jo/one",
  frame: home,
  screenTitle: "Home",
  selection: null,
};
const session: FootPlace = {
  kind: "session",
  session: agentSession({ id: "own" }),
};
const created = () => Response.json(agentMessage(2), { status: 201 });

function contextTab(...args: Parameters<typeof agentRequests>) {
  const requests = agentRequests(...args);
  const useSends = () => {
    const context = useMessageContext("jo/one");
    const tab = useAgentTab({
      projectId: "project",
      branchName: "jo/one",
      branchId: "made-branch",
      apply: () => undefined,
      onStarted: () => undefined,
      onSpent: () => undefined,
      context,
    });
    return { context, tab };
  };
  const hook = renderHook(useSends, { wrapper: ConfiguredPage });
  const send = async (body: string) => {
    act(() => hook.result.current.tab.setText(session, body));
    await act(async () => {
      hook.result.current.tab.sendFrom(session);
      await setImmediate();
    });
  };
  const sent = async () =>
    Promise.all(
      requests.map((request): Promise<unknown> => request.clone().json()),
    );
  return { ...hook, send, sent };
}

test("with no frame on the stage the tab has no context, and a message goes without one", async (t) => {
  const { result, send, sent } = contextTab(t, created());
  assert.equal(result.current.context.context, undefined);
  await send("Hello");
  assert.deepEqual(await sent(), [
    { body: "Hello", model: "opus", effort: "high" },
  ]);
});

test("a send gives the stage's context and keeps the chip, Remove leaves it out of one message, and a move in the same frame changes nothing", async (t) => {
  const { result, send, sent } = contextTab(t, created(), created(), created());
  act(() => result.current.context.onStageView(homeView));
  assert.deepEqual(result.current.context.context, homeContext);
  const shown = result.current.context.context;
  act(() =>
    result.current.context.onStageView({
      ...homeView,
      view: { ...homeView.view, x: 40, zoom: 2 },
    }),
  );
  assert.equal(result.current.context.context, shown);

  await send("Round the corners");
  assert.deepEqual(result.current.context.context, homeContext);
  act(() => result.current.context.remove());
  assert.equal(result.current.context.context, undefined);
  await send("No context here");
  assert.deepEqual(result.current.context.context, homeContext);
  await send("And here again");

  const bodies = (await sent()) as { body: string; context?: unknown }[];
  assert.deepEqual(
    bodies.map((body) => [body.body, body.context ?? null]),
    [
      ["Round the corners", homeContext],
      ["No context here", null],
      ["And here again", homeContext],
    ],
  );
});

test("a new selection or another entry brings a removed chip back, and the stage's end takes it away", async (t) => {
  const { result } = contextTab(t);
  await act(setImmediate);
  const shown = () => result.current.context.context;
  act(() => result.current.context.onStageView(homeView));
  act(() => result.current.context.remove());
  act(() =>
    result.current.context.onStageView({
      ...homeView,
      view: { ...homeView.view, frame: { ...home, viewport: "mobile" } },
    }),
  );
  assert.equal(shown(), undefined);
  act(() =>
    result.current.context.onStageSelection({
      frame: home,
      key: "b".repeat(64),
      names: {
        screen: "Home",
        component: { path: "components/hero", title: "Hero" },
      },
    }),
  );
  assert.equal(shown()?.selection?.kind, "instance");
  act(() => result.current.context.remove());
  act(() => result.current.context.onStageSelection(null));
  assert.equal(shown()?.selection, null);
  act(() => result.current.context.onStageView({ view: null, reader: false }));
  assert.equal(shown(), undefined);
});
