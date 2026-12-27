import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { useEffect, useRef } from "react";

import { api } from "../../api/client";
import type { AgentBranch, Publication } from "../../api/types";
import { ConfigurationProvider } from "../../data/configuration-provider";
import type { PublicationRef } from "../../data/publications";
import {
  useCommitHandoff,
  useStageLatest,
} from "../../screens/viewer/commit-handoff";
import { useScreenEntry } from "../../screens/viewer/screen-entry";
import { useDraftGuard } from "../../viewer/comments/discard";
import type { ViewerEntry } from "../../viewer/entry";
import { shownRef } from "../../viewer/entry-parts";
import { latestPollIntervalMs } from "../../viewer/latest";
import { apiFailure } from "../api-responses";
import { configuration } from "../data/agent-fixtures";

import { project as anyProject, session } from "./agent-access-fixtures";
import { agentBranch, agentSession } from "./agent-fixtures";
import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

const project = { ...anyProject, workspaceSlug: "acme", slug: "web" };

/** A full commit SHA of one digit. */
export const sha = (digit: string) => digit.repeat(40);

/** The sandbox of an agent branch whose live screens show. */
export const liveSandbox: AgentBranch["sandbox"] = {
  state: "running",
  step: null,
  link: { id: "link", online: true, serve: "ready" },
};

/**
 * Open the project's address, or the address of `named`, over a repository that `publish` changes. Each
 * branch that `agents` names is an agent branch with the given sandbox, and
 * the reader is then signed in.
 */
export async function atProject(
  t: TestContext,
  first: [branch: string, headSha: string],
  agents: Record<string, AgentBranch["sandbox"]> = {},
  named: { ref?: PublicationRef } = {},
) {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  t.mock.getter(document, "visibilityState", () => "visible");
  t.mock.method(globalThis, "WebSocket", function () {
    return Object.assign(new EventTarget(), { close: () => undefined });
  });
  const agentRows = Object.entries(agents).map(([name, sandbox]) =>
    agentBranch({ id: "agent-" + name, name, projectId: project.id, sandbox }),
  );
  const heads = new Map<string, string>();
  const targets = new Map<string, string>();
  const published: Publication[] = [];
  const publish = (branch: string, headSha: string) => {
    const row = publication({
      id: `${branch}-${headSha.slice(0, 7)}`,
      projectId: project.id,
      branch,
      headSha,
    });
    published.unshift(row);
    heads.set(branch, headSha);
    targets.set(branch, row.id);
    return row;
  };
  // The list has two pages, and `topic` stands alone on the last one.
  const branchPage = (place: "first" | "last") =>
    Response.json({
      items: (place === "first" ? ["main", "alpha"] : ["topic"]).map((name) =>
        branchRow(name, {
          headSha: heads.get(name) ?? null,
          latestPublicationId: targets.get(name) ?? null,
        }),
      ),
      nextCursor: place === "first" ? "last" : null,
    });
  const reads: string[] = [];
  const state = {
    failing: false,
    /** Whether the catalogue installs what the address resolves. */
    installs: true,
    /** What the catalogue installed instead, before the address resolved. */
    before: undefined as ViewerEntry | undefined,
    /** Holds each answer of a read until it resolves. */
    held: undefined as Promise<void> | undefined,
  };
  const http: Middleware = {
    async onRequest({ schemaPath, request, params }) {
      const { search } = new URL(request.url);
      reads.push(schemaPath.replace("/v1/projects/{projectId}/", "") + search);
      const page = (items: unknown[]) =>
        Response.json({ items, nextCursor: null });
      await state.held;
      if (state.failing) {
        const { status, body } = apiFailure("unavailable");
        return new Response(body, { status });
      }
      switch (schemaPath) {
        case "/v1/configuration":
          return Response.json(
            configuration({ branchSandboxes: agentRows.length > 0 }),
          );
        case "/v1/projects/{projectId}/agent-sessions": {
          const name = new URL(request.url).searchParams.get("branch");
          return page(
            agentRows
              .filter((row) => name === null || row.name === name)
              .map((row) => agentSession(row, "session-" + row.name)),
          );
        }
        case "/v1/projects/{projectId}/agent-branches/{branchId}":
          return Response.json(
            agentRows.find((row) => row.id === params.path?.branchId),
          );
        case "/v1/projects/{projectId}/branches":
          return branchPage(
            new URL(request.url).searchParams.has("cursor") ? "last" : "first",
          );
        case "/v1/projects/{projectId}/publications": {
          const commit = new URL(request.url).searchParams.get("commit");
          return page(
            published.filter(
              (row) => commit === null || row.headSha === commit,
            ),
          );
        }
        case "/v1/projects/{projectId}/publications/{publicationId}":
          return Response.json(
            published.find((row) => row.id === params.path?.publicationId),
          );
        default:
          assert.fail("Unexpected API read " + schemaPath);
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const shown = publish(...first);
  const followed: string[] = [];
  const router = { push: (href: string) => void followed.push(href) };
  const { result, rerender, unmount } = renderHook(
    ({ selectedScreen }: { selectedScreen?: string }) => {
      const screen = useScreenEntry({
        session: agentRows.length > 0 ? session : undefined,
        project,
        named,
        pullRequests: undefined,
      });
      const { entry } = screen;
      const change = useCommitHandoff("project");
      const guard = useDraftGuard(router);
      const catalogue = useRef(entry);
      if (state.installs) catalogue.current = entry;
      const installed = state.before ?? catalogue.current;
      useEffect(() => change.installed(installed));
      const { offer } = useStageLatest({
        project,
        screen,
        shown: {
          entry: installed,
          publicationRef: shownRef(undefined, installed),
        },
        installed,
        change,
        guard,
        selectedScreen,
        leaveSnapshot: () => undefined,
      });
      return { entry, offer };
    },
    { wrapper: ConfigurationProvider, initialProps: {} },
  );
  t.after(unmount);
  const settle = () => act(() => setImmediate());
  await settle();
  const at = (row: Publication, branch = row.branch) => ({
    kind: "publication",
    publication: row,
    reference: { kind: "branch", name: branch },
  });
  /** What the viewer offers now, as its commit and its state. */
  const offered = () => {
    const { offer } = result.current;
    return offer && [offer.sha, offer.state];
  };
  if (!(shown.branch !== null && shown.branch in agents))
    assert.deepEqual(result.current.entry, at(shown));
  return {
    state,
    publish,
    heads,
    targets,
    followed,
    agentRows,
    shown,
    offered,
    entry: () => result.current.entry,
    /** What the last poll read. */
    reads,
    /** What the next poll offers, as its commit and its state. */
    async poll() {
      reads.length = 0;
      await act(async () => t.mock.timers.tick(latestPollIntervalMs));
      await settle();
      return offered();
    },
    /** Hold each read until the returned function runs. */
    hold() {
      const { promise, resolve } = Promise.withResolvers<void>();
      t.after(() => resolve());
      state.held = promise;
      return async () => {
        state.held = undefined;
        resolve();
        await settle();
      };
    },
    /** The reader opens another screen. */
    async openScreen(selectedScreen: string) {
      rerender({ selectedScreen });
      await settle();
    },
    async press() {
      await act(async () => result.current.offer?.open?.());
      await settle();
    },
    /** Expect the stage to show `row` on its branch, or on another. */
    stays(row: Publication, branch?: string) {
      assert.deepEqual(result.current.entry, at(row, branch));
    },
    /** Expect the stage to show `row`, with nothing offered. */
    shows(row: Publication, branch?: string) {
      assert.deepEqual(result.current.entry, at(row, branch));
      assert.equal(result.current.offer, undefined);
    },
  };
}
