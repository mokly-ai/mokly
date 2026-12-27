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
import { branchPath } from "../../../navigation/paths";
import { defaultModelChoice } from "../../../viewer/agent/model";
import { takeStart } from "../../../viewer/agent/start-handoff";
import { agentTabId } from "../../../viewer/agent/tab-id";
import type { ViewerAgent } from "../../../viewer/agent/use-viewer-agent";
import {
  agentBranch,
  agentSession,
  configuration,
} from "../../data/agent-fixtures";
import { forget, seen } from "../../press-doubles";
import { signedIn } from "../../session/signed-in-doubles";
import { building, owner } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

import { fieldText, reduceMotion } from "./own-session";

/*
 * A start of an agent branch that answers late, on the complete path of each
 * of the viewer's two starts: Create of the New branch dialog, and the first
 * message of the Agent tab's draft. The API holds the start until the test
 * answers it. Only a reader who is still on the page moves to the new branch.
 */
registerViewerModules();

const made = agentBranch({ projectId: building.id });
const newBranch = branchPath(building.workspaceSlug, building.slug, made.name);
const frame = {
  screenPath: "screens/home",
  viewport: "desktop",
  colorScheme: "light",
} as const;

/** Draw the viewer of `main`, and give what its reader does and sees. */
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
        case "GET /v1/projects/{projectId}/start-branches":
          return page({ name: "main", default: true, committedAt: null });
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
  const { NewBranchHost, useNewBranchDialog } =
    await import("../../../screens/viewer/new-branch-host");
  const nothing = () => undefined;
  const viewed = {
    project: building,
    publicationRef: { kind: "branch", name: "main" },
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
    dialog?: ReturnType<typeof useNewBranchDialog>;
  } = {};
  function Viewer() {
    const agent = useViewerAgent({
      ...viewed,
      session: signedIn,
      projectRead,
      workspace: owner,
      onRetryWorkspace: nothing,
      panel,
      openSettings: nothing,
    });
    const dialog = useNewBranchDialog("/acme/web");
    Object.assign(shown, { agent, dialog });
    if (!dialog.open) return agent.hostTab?.content;
    return createElement(NewBranchHost, {
      ...viewed,
      dialog,
      agent,
      readerId: signedIn.user.id,
      pullRequest: undefined,
      build: undefined,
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
  const field = () =>
    screen.findByRole("textbox", { name: "Message Claude" }, { timeout: 9000 });
  await field();
  return {
    leave: unmount,
    openDialog: () => act(() => shown.dialog?.show()),
    dismiss: () => act(() => shown.dialog?.close()),
    /** Write a message in the open composer or dialog. */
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
    /** A notice's way on closes the dialog and keeps what it holds. */
    keepDraft: () =>
      act(() =>
        shown.dialog?.keep({
          message: fieldText() ?? "",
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
        start.resolve(Response.json({ branch: made, session }));
        await setImmediate();
      }),
    state: () => ({
      moves: [...seen.pushed],
      held: takeStart(building.id, made.name) !== undefined,
      dialog: shown.dialog?.open,
    }),
    context: () => shown.agent?.context.context,
  };
}

for (const [name, inDialog] of [
  ["Create of the New branch dialog", true],
  ["the first message of the Agent tab's draft", false],
] as const) {
  test(`${name} opens the new branch for a reader who stays, and hands its answer over`, async (t) => {
    const page = await viewer(t);
    if (inDialog) page.openDialog();
    await page.write("Give the cards one height");
    await page.send();
    await page.answer();
    assert.deepEqual(page.state(), {
      moves: [newBranch],
      held: true,
      dialog: false,
    });
  });

  test(`${name} moves no reader who left before its answer, and holds no answer`, async (t) => {
    const page = await viewer(t);
    if (inDialog) page.openDialog();
    await page.write("Give the cards one height");
    await page.send();
    page.leave();
    await page.answer();
    const { moves, held } = page.state();
    assert.deepEqual({ moves, held }, { moves: [], held: false });
  });
}

test("a start opens the new branch after the reader only closed its dialog", async (t) => {
  const page = await viewer(t);
  page.openDialog();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  await page.answer();
  assert.deepEqual(page.state(), {
    moves: [newBranch],
    held: true,
    dialog: false,
  });
});

test("a start leaves the message of a dialog that the reader opened again, and its removed context, and holds no answer", async (t) => {
  const page = await viewer(t);
  page.openDialog();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openDialog();
  page.removeContext();
  await page.write("Round the corners");
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, dialog: true });
  assert.equal(fieldText(), "Round the corners");
  assert.equal(page.context(), undefined);
});

test("a start uses up the Remove of its own message, so a dialog that the reader opened again gives the context", async (t) => {
  const page = await viewer(t);
  page.openDialog();
  page.removeContext();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openDialog();
  assert.equal(page.context(), undefined);
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, dialog: true });
  assert.equal(page.context()?.branch, "main");
});

test("a start leaves the draft that a second dialog kept for its next opening", async (t) => {
  const page = await viewer(t);
  page.openDialog();
  await page.write("Give the cards one height");
  await page.send();
  page.dismiss();
  page.openDialog();
  await page.write("Round the corners");
  page.keepDraft();
  await page.answer();
  assert.deepEqual(page.state(), { moves: [], held: false, dialog: false });
  page.openDialog();
  assert.equal(fieldText(), "Round the corners");
});
