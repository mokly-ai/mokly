import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { threadPath } from "../../../navigation/paths";
import { defaultModelChoice } from "../../../viewer/agent/model";
import { takeStart } from "../../../viewer/agent/start-handoff";
import { agentTabId } from "../../../viewer/agent/tab-id";
import type { ViewerAgent } from "../../../viewer/agent/use-viewer-agent";
import {
  agentBranch,
  agentSession,
  configuration,
} from "../../data/agent-fixtures";
import { thread } from "../../data/thread-fixtures";
import { forget, seen } from "../../press-doubles";
import { signedIn } from "../../session/signed-in-doubles";
import { building, owner } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

import { fieldText, reduceMotion } from "./own-session";

/*
 * A start that answers late, on the complete path of each of the viewer's two
 * starts: Create thread of the New thread box, and the first message on a
 * branch with no sessions. The API holds the start until the test answers it.
 * Only a reader who is still on the page moves to the new thread, and a first
 * message on a branch keeps the reader there.
 */
registerViewerModules();

const made = agentBranch({ projectId: building.id });
const created = thread({ branch: made.name });
const newThread = threadPath(
  building.workspaceSlug,
  building.slug,
  created.shortId,
);
/** The names of the message's field, in the Agent tab and in the box. */
const names = { tab: "Message Claude", box: "Message Claude (optional)" };
const frame = {
  screenPath: "screens/home",
  viewport: "desktop",
  colorScheme: "light",
} as const;

/** Draw the viewer of a thread, and give what its reader does and sees. */
async function viewer(t: TestContext) {
  reduceMotion(t);
  forget();
  takeStart(building.id, made.name);
  const start = Promise.withResolvers<Response>();
  const asked = Promise.withResolvers<void>();
  const page = (...items: unknown[]) =>
    Response.json({ items, nextCursor: null });
  const mock: Middleware = {
    onRequest({ request, schemaPath }) {
      switch (request.method + " " + schemaPath) {
        case "GET /v1/configuration":
          return Response.json(configuration());
        case "POST /v1/projects/{projectId}/threads":
        case "POST /v1/projects/{projectId}/agent-branches":
          asked.resolve();
          return start.promise;
        default:
          return page();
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
  const { NewThreadHost, useNewThreadBox } =
    await import("../../../screens/viewer/new-thread-host");
  const { useCreatedThread } =
    await import("../../../screens/viewer/threads-host");
  const { useProjectThreads } = await import("../../../viewer/threads/scope");
  const nothing = () => undefined;
  const viewed = {
    project: building,
    publicationRef: { kind: "branch", name: made.name },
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
  const shown: {
    agent?: ViewerAgent;
    box?: ReturnType<typeof useNewThreadBox>;
  } = {};
  function Viewer() {
    const agent = useViewerAgent({
      ...viewed,
      branch: made.name,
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
    const box = useNewThreadBox("/acme/web");
    const threads = useProjectThreads(building.id);
    const onCreated = useCreatedThread(building, threads, agent);
    Object.assign(shown, { agent, box });
    if (!box.open) return agent.hostTab?.content;
    return createElement(NewThreadHost, {
      project: building,
      box,
      agent,
      readerId: signedIn.user.id,
      onCreated,
      openSettings: nothing,
    });
  }
  const { unmount } = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ConfigurationProvider, {
        children: createElement(Viewer),
      }),
    }),
  );
  const name = () => (shown.box?.open ? names.box : names.tab);
  const field = () =>
    screen.findByRole("textbox", { name: name() }, { timeout: 9000 });
  await field();
  return {
    leave: unmount,
    openBox: () => act(() => shown.box?.show()),
    dismiss: () => act(() => shown.box?.close()),
    /** Write a message in the open composer or box. */
    async write(value: string) {
      fireEvent.change(await field(), { target: { value } });
      await act(setImmediate);
    },
    /** Send the message, and wait until the API holds its start. */
    async send() {
      const composer = await field();
      await act(async () => {
        fireEvent.keyDown(composer, { key: "Enter" });
        await asked.promise;
      });
    },
    /** A notice's way on closes the box and keeps what it holds. */
    keepDraft: () =>
      act(() =>
        shown.box?.keep({
          title: "",
          message: fieldText(names.box) ?? "",
          files: [],
          model: defaultModelChoice,
          picked: undefined,
        }),
      ),
    /** The stage shows a screen, and the reader takes its chip away. */
    removeContext() {
      act(() =>
        shown.agent?.context.onStageView({
          view: { zoom: 1, frame, x: 0, y: 0, names: { screen: "Home" } },
          reader: false,
        }),
      );
      act(() => shown.agent?.context.remove());
    },
    answer: () =>
      act(async () => {
        const session = agentSession({ projectId: building.id });
        const body = { thread: created, branch: made, session };
        start.resolve(Response.json(body, { status: 201 }));
        await setImmediate();
      }),
    state: () => ({
      moves: [...seen.pushed],
      held: takeStart(building.id, made.name) !== undefined,
      box: shown.box?.open,
    }),
    /** How many sessions the Agent tab's row shows. */
    tabs: () => screen.queryAllByRole("listitem").length,
    text: () => fieldText(name()),
    context: () => shown.agent?.context.context,
  };
}

test("Create thread opens the new thread for a reader who stays, and hands its answer over", async (t) => {
  const page = await viewer(t);
  page.openBox();
  await page.write("Give the cards one height");
  await page.send();
  await page.answer();
  const state = { moves: [newThread], held: true, box: false };
  assert.deepEqual(page.state(), state);
});

test("the first message on a branch shows its session there and moves nobody", async (t) => {
  const page = await viewer(t);
  await page.write("Give the cards one height");
  await page.send();
  assert.equal(page.tabs(), 0);
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, box: false });
  assert.equal(page.tabs(), 1);
  assert.equal(page.text(), "");
});

for (const [name, inBox] of [
  ["Create thread", true],
  ["the first message on a branch", false],
] as const)
  test(`${name} moves no reader who left before its answer, and holds no answer`, async (t) => {
    const page = await viewer(t);
    if (inBox) page.openBox();
    await page.write("Give the cards one height");
    await page.send();
    page.leave();
    await page.answer();
    const { moves, held } = page.state();
    assert.deepEqual({ moves, held }, { moves: [], held: false });
  });

test("a start opens the new thread after the reader only closed its box", async (t) => {
  const page = await viewer(t);
  page.openBox();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  await page.answer();
  const state = { moves: [newThread], held: true, box: false };
  assert.deepEqual(page.state(), state);
});

test("a start leaves the message of a box that the reader opened again, and its removed context, and holds no answer", async (t) => {
  const page = await viewer(t);
  page.openBox();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openBox();
  page.removeContext();
  await page.write("Round the corners");
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, box: true });
  assert.equal(page.text(), "Round the corners");
  assert.equal(page.context(), undefined);
});

test("a start uses up the Remove of its own message, so a box that the reader opened again gives the context", async (t) => {
  const page = await viewer(t);
  page.openBox();
  page.removeContext();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openBox();
  assert.equal(page.context(), undefined);
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, box: true });
  assert.equal(page.context()?.branch, made.name);
});

test("a start leaves the draft that a second box kept for its next opening", async (t) => {
  const page = await viewer(t);
  page.openBox();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openBox();
  await page.write("Round the corners");
  page.keepDraft();
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, box: false });
  page.openBox();
  assert.equal(page.text(), "Round the corners");
});
