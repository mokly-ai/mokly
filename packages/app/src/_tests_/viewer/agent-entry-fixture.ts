import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { AgentBranch, Build, Publication } from "../../api/types";
import type { DiscoveryAnswer } from "../../data/agent-discovery";
import { useViewerBuild } from "../../screens/viewer/viewer-build";
import type { ViewerAddress, ViewerEntry } from "../../viewer/entry";
import { useViewerEntry } from "../../viewer/use-viewer-entry";
import { agentsOn, configuration } from "../data/agent-fixtures";

import { agentBranch, agentSession } from "./agent-fixtures";
import { branchRow, logWindow, pullRow } from "./build-fixtures";
import { publication } from "./fixtures";
import { useInstalledScreens } from "./session-host-fixture";
import type { Viewer } from "./session-host-fixture";

function page<T>(items: T[], nextCursor: string | null = null) {
  return Response.json({ items, nextCursor });
}

let nextProject = 0;

export function agentEntryFixture(
  t: TestContext,
  options: {
    olderPages?: number;
    firstReadFails?: boolean;
    ordinary?: boolean;
    /** Open the project's address, which shows the first ready branch. */
    atProject?: boolean;
    /** What shows the entry; by default it installs live screens at once. */
    useStage?: (viewer: Viewer) => void;
  } = {},
) {
  const branch = agentBranch({
    projectId: "agent-project-" + ++nextProject,
    sandbox: { state: "paused", step: null, link: null },
  });
  const saved = new Map<string, Publication>();
  const state = {
    readFails: options.firstReadFails ?? false,
    branch,
    build: undefined as Build | undefined,
    branchReads: 0,
    referenceReads: 0,
    observedHead: null as string | null,
    exactPublicationReads: 0,
    publicationReads: [] as Array<[string | null, number]>,
    closed: 0,
  };
  const olderPages = options.olderPages ?? 0;
  const useStage = options.useStage ?? useInstalledScreens;
  let visible = true;
  t.mock.getter(document, "visibilityState", () =>
    visible ? "visible" : "hidden",
  );
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const sockets: EventTarget[] = [];
  t.mock.method(globalThis, "WebSocket", function () {
    const socket = Object.assign(new EventTarget(), {
      close: () => {
        state.closed += 1;
      },
    });
    sockets.push(socket);
    return socket;
  });
  const http: Middleware = {
    onRequest({ schemaPath, request, params }) {
      const query = new URL(request.url).searchParams;
      const offset = Number(query.get("cursor"));
      switch (schemaPath) {
        case "/v1/configuration":
          return Response.json(
            configuration({ branchSandboxes: !options.ordinary }),
          );
        case "/v1/projects/{projectId}/agent-sessions":
          return page([agentSession(branch, "session")]);
        case "/v1/projects/{projectId}/agent-branches/{branchId}":
          state.branchReads += 1;
          if (state.readFails) {
            return Response.json(
              {
                error: {
                  code: "unavailable",
                  reason: "unavailable",
                  message: "Try again shortly.",
                },
              },
              { status: 503 },
            );
          }
          // Fetch a local response so the project read runs the response middleware.
          return new Request(
            `data:application/json,${encodeURIComponent(JSON.stringify(state.branch))}`,
          );
        case "/v1/projects/{projectId}/branches":
          state.referenceReads += 1;
          if (offset < olderPages * 50) {
            return page(
              Array.from({ length: 50 }, (_, index) =>
                branchRow("a/other-" + String(offset + index).padStart(4, "0")),
              ),
              String(offset + 50),
            );
          }
          return page(
            [branch.name, branch.startBranch].map((name) =>
              branchRow(name, {
                headSha: state.observedHead,
                latestPublicationId: saved.get(name)?.id ?? null,
                newestBuild:
                  name === branch.name ? (state.build ?? null) : null,
              }),
            ),
          );
        case "/v1/projects/{projectId}/pull-requests":
          return page([
            pullRow({
              branch: branch.name,
              latestPublicationId: saved.get(branch.name)?.id ?? null,
            }),
          ]);
        case "/v1/projects/{projectId}/publications": {
          const name = query.get("branch");
          state.publicationReads.push([name, offset]);
          if (name === branch.name && offset < olderPages * 50) {
            return page(
              Array.from({ length: 50 }, (_, index) =>
                publication({
                  id: "older-" + (offset + index),
                  branch: name,
                  state: index === 0 ? "ready" : "failed",
                  catalogueUrl: null,
                }),
              ),
              String(offset + 50),
            );
          }
          const commit = query.get("commit");
          const row =
            name === null
              ? [...saved.values()].find(({ headSha }) => headSha === commit)
              : saved.get(name);
          return page(row ? [row] : []);
        }
        case "/v1/projects/{projectId}/publications/{publicationId}":
          state.exactPublicationReads += 1;
          return Response.json(
            [...saved.values()].find(
              ({ id }) => id === params.path?.publicationId,
            ),
          );
        case "/v1/projects/{projectId}/builds/{buildId}":
          return Response.json(state.build);
        case "/v1/projects/{projectId}/builds/{buildId}/log":
          return Response.json(logWindow([], { complete: true }));
        case "/v1/projects/{projectId}/threads":
          return page([]);
        default:
          assert.fail("Unexpected API read " + schemaPath);
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));

  let settle: ((answer: DiscoveryAnswer) => void) | undefined;
  const address: ViewerAddress = {
    projectId: branch.projectId,
    ref: options.atProject ? undefined : { kind: "branch", name: branch.name },
    publishingAllowed: true,
    viewSandbox: false,
  };
  return {
    state,
    sockets,
    save(id: string, name = branch.name, headSha?: string) {
      const row = publication({
        id,
        branch: name,
        projectId: branch.projectId,
        catalogueUrl: `https://p-${id}.catalogues.example`,
        ...(headSha === undefined ? {} : { headSha }),
      });
      saved.set(name, row);
      return row;
    },
    /**
     * Mount the viewer's entry where `discovery` is what the page's
     * configuration answer says, by default a deployment that runs agents.
     */
    async mount(discovery: DiscoveryAnswer = agentsOn()) {
      const hook = renderHook(
        ({ answer }: { answer: DiscoveryAnswer }) => {
          const viewer = useViewerEntry(
            address,
            answer,
            undefined,
            true,
            true,
            false,
          );
          const build = useViewerBuild(
            address.projectId,
            viewer.entry,
            viewer.reload,
            true,
          );
          useStage(viewer);
          return { ...viewer, build };
        },
        { initialProps: { answer: discovery } },
      );
      settle = (answer) => hook.rerender({ answer });
      t.after(hook.unmount);
      await act(async () => undefined);
      return hook.result;
    },
    /** The configuration answer of a mounted entry comes in. */
    async settle(answer: DiscoveryAnswer) {
      await act(async () => settle?.(answer));
    },
    async open() {
      assert.equal(sockets.length, 1);
      await act(async () => sockets[0].dispatchEvent(new Event("open")));
    },
    async failOpen() {
      const socket = sockets.at(-1);
      assert.ok(socket);
      await act(async () => socket.dispatchEvent(new CloseEvent("close")));
    },
    async notice(kind: string, id: string) {
      const data = JSON.stringify({ type: "notice", kind, id, sequence: 0 });
      await act(async () =>
        sockets[0].dispatchEvent(new MessageEvent("message", { data })),
      );
    },
    async resync() {
      await act(async () =>
        sockets[0].dispatchEvent(
          new MessageEvent("message", { data: '{"type":"resync"}' }),
        ),
      );
    },
    async tick(ms: number) {
      await act(async () => t.mock.timers.tick(ms));
    },
    async showTab(next: boolean) {
      visible = next;
      await act(async () =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
    },
  };
}

export function stageOf(entry: ViewerEntry) {
  assert.equal(entry.kind, "agent-branch");
  return entry.stage;
}

export function liveSandbox(branch: AgentBranch): AgentBranch {
  return {
    ...branch,
    sandbox: {
      state: "running",
      step: null,
      link: { id: "link", online: true, serve: "ready" },
    },
  };
}

/** The running sandbox of a live branch whose link went offline. */
export function offlineLink(branch: AgentBranch): AgentBranch {
  return {
    ...branch,
    sandbox: {
      state: "running",
      step: null,
      link: { id: "link", online: false, serve: "ready" },
    },
  };
}
