import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import { useViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import type { ViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import { catalogueReads } from "../../viewer/catalogue-source.web";
import type { ViewerEntry } from "../../viewer/entry";
import { defaultSelection } from "../../viewer/host";
import { CatalogueSourceContext } from "../../viewer/source-context";
import { createCatalogueSources } from "../../viewer/source-store";

import { agentBranch } from "./agent-fixtures";
import { fixtureDetail, fixtureIndex } from "./catalogue-file-fixture";
import { publication } from "./fixtures";
import { owner, project as privateProject } from "./stage-view-fixtures";
import { registerViewerModules } from "./viewer-modules";

const origin = "https://s-session.catalogues.example";
const storedOrigin = "https://p-stored.catalogues.example";
// A public project reads its stored screens with no access exchange.
const project = { ...privateProject, visibility: "public" } as const;
const screen = "guide";
const generation = "7".repeat(64);

export const sessionPaths = {
  exchange: "/_access",
  index: "/mokly-viewer/index.json",
  detail: `/mokly-viewer/entries/${screen}.json`,
  descriptor: "/mokly-viewer/live.json",
  events: "/mokly-viewer/events",
};

const liveIndex = { ...fixtureIndex(), live: { generation } };
const detail = fixtureDetail(screen);
const descriptor = {
  schemaVersion: 3,
  generation,
  render: { token: "session-render-token" },
};

export const liveStage: ViewerEntry = {
  kind: "agent-branch",
  branch: agentBranch({
    sandbox: {
      state: "running",
      step: null,
      link: { id: "link", online: true, serve: "ready" },
    },
  }),
  stage: { kind: "live" },
};
/** The same agent branch with its stored screens on the stage. */
export const storedStage: ViewerEntry = {
  ...liveStage,
  stage: {
    kind: "publication",
    publication: publication({ catalogueUrl: storedOrigin }),
  },
};
const selection = { ...defaultSelection, screen, viewport: "desktop" } as const;

async function loadStage(shows: (catalogue: ViewerCatalogue) => void) {
  const modules = registerViewerModules();
  const [{ ViewerHost }, { stageView }] = await Promise.all([
    import("../../viewer/published.web"),
    import("../../viewer/stage-view"),
  ]).finally(() => modules.deregister());
  const sources = createCatalogueSources(catalogueReads());
  const noop = () => undefined;
  const theme = paletteUiTheme("light");
  interface StageProps {
    entry: ViewerEntry;
    holdReady: boolean;
  }
  function Inner({ entry, holdReady }: StageProps) {
    const catalogue = useViewerCatalogue(project, entry, holdReady);
    shows(catalogue);
    const view = stageView({
      entry,
      project,
      workspace: owner,
      access: catalogue.access.state,
      catalogue: catalogue.state,
      liveOrigin: catalogue.liveOrigin,
      isPullRequest: false,
      named: false,
      member: true,
      build: { status: "idle" },
      actions: {
        onChoose: noop,
        onRetryEntry: noop,
        onRetryWorkspace: noop,
        onRetryAccess: catalogue.access.retry,
        onRetryBuild: noop,
        onCancelled: noop,
        onReload: noop,
        onOpenBilling: noop,
      },
    });
    return createElement(SharedUiThemeProvider, {
      theme,
      children: createElement(ViewerHost, {
        catalogue: catalogue.hosted,
        selection,
        status: view.status,
        stageMessage: view.message,
        theme: "light",
        holdReady,
        liveStart: catalogue.liveStart,
        sourceTag: catalogue.source?.tag,
        onSourceChange: catalogue.source?.onSourceChange,
        onSourceClear: catalogue.source?.clear,
      }),
    });
  }
  return function Stage(props: StageProps) {
    return createElement(CatalogueSourceContext.Provider, {
      value: sources,
      children: createElement(Inner, props),
    });
  };
}

interface SessionOptions {
  confirmation?: Promise<void>;
  renewal?: Promise<void>;
  unauthorizedOnce?: string[];
  detailStatus?: number;
  confirmStatus?: number;
  refusedGrants?: number[];
  /** Holds the index read of the stored screens until it resolves. */
  storedIndex?: Promise<void>;
}

/** The real stage and viewer read one fake session host through Fetch. */
export function liveSession(t: TestContext, options: SessionOptions = {}) {
  let grants = 0;
  let cookie = false;
  let confirming = true;
  const unauthorized = new Set(options.unauthorizedOnce);
  const order: string[] = [];
  const requests: {
    path: string;
    method: string;
    credentials?: RequestCredentials;
  }[] = [];
  const refused = new Set(options.refusedGrants);
  const host: Middleware = {
    onRequest({ schemaPath, params }) {
      assert.equal(
        schemaPath,
        schemaPath.includes("/view-sandboxes/")
          ? "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants"
          : "/v1/projects/{projectId}/agent-branches/{branchId}/screen-grants",
      );
      assert.deepEqual(params.path, {
        projectId: "project",
        ...(schemaPath.includes("/view-sandboxes/")
          ? { viewSandboxId: "view" }
          : { branchId: "agent-branch" }),
      });
      order.push("grant");
      grants += 1;
      // Bound the failure case if the stage starts remounting on every error.
      if (grants > Math.max(4, ...refused) + 1 || refused.has(grants))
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
      return Response.json({
        grant: `grant-${grants}`,
        exchangeUrl: origin + sessionPaths.exchange,
        screensUrl: origin,
      });
    },
  };
  api.use(host);
  t.after(() => api.eject(host));

  const fetchSession: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const path = url.pathname;
    const method = init?.method ?? "GET";

    async function respond() {
      if (url.origin === storedOrigin) {
        if (path === sessionPaths.index) await options.storedIndex;
        if (path === sessionPaths.index) return Response.json(fixtureIndex());
        if (path === sessionPaths.detail) return Response.json(detail);
        return new Response(null, { status: 404 });
      }
      assert.equal(url.origin, origin);
      order.push(path);
      requests.push({ path, method, credentials: init?.credentials });
      if (init?.credentials !== "include")
        return new Response(null, { status: 401 });
      if (path === sessionPaths.exchange) {
        if (grants > 1) await options.renewal;
        init.signal?.throwIfAborted();
        cookie = true;
        return new Response(null, { status: 204 });
      }
      if (!cookie || unauthorized.delete(path))
        return new Response(null, { status: 401 });
      if (path === sessionPaths.index) {
        if (confirming) {
          confirming = false;
          await options.confirmation;
          if (options.confirmStatus !== undefined || method === "HEAD")
            return new Response(null, { status: options.confirmStatus ?? 200 });
        }
        return Response.json(liveIndex);
      }
      if (path === sessionPaths.detail)
        return Response.json(detail, { status: options.detailStatus ?? 200 });
      if (path === sessionPaths.descriptor) return Response.json(descriptor);
      if (path === sessionPaths.events)
        return new Response(new ReadableStream<Uint8Array>(), {
          headers: { "content-type": "text/event-stream" },
        });
      return new Response(null, { status: 404 });
    }

    const response = await respond();
    Object.defineProperty(response, "url", { value: url.href });
    return response;
  };
  t.mock.method(globalThis, "fetch", fetchSession);

  let visibility: DocumentVisibilityState = "visible";
  t.mock.getter(document, "visibilityState", () => visibility);
  return {
    grants: () => grants,
    order,
    requests,
    async tick(ms: number) {
      await act(async () => t.mock.timers.tick(ms));
    },
    async showTab(state: DocumentVisibilityState) {
      visibility = state;
      await act(async () =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
    },
    async mount(holdReady = false, entry = liveStage) {
      let catalogue: ViewerCatalogue;
      const Stage = await loadStage((next) => (catalogue = next));
      const view = render(createElement(Stage, { entry, holdReady }));
      await act(async () => undefined);
      return {
        ...view,
        shown: () => catalogue.shown,
        liveStart: () => catalogue.liveStart,
        installed: () => catalogue.source?.installed?.snapshot,
        viewer: () => view.container.querySelector("[data-mkc-viewer-host]"),
        shell: () => view.container.querySelector("[data-mokly-shell]"),
        frameOrigins: () =>
          [...view.container.querySelectorAll("iframe")].map(
            (frame) => new URL(frame.src).origin,
          ),
        /** Give the same stage another source, as a change of entry does. */
        async change(next: ViewerEntry) {
          await act(async () =>
            view.rerender(createElement(Stage, { entry: next, holdReady })),
          );
        },
        async show() {
          await act(async () =>
            view.rerender(
              createElement(Stage, { entry: liveStage, holdReady: false }),
            ),
          );
        },
        async leave() {
          await act(async () =>
            view.rerender(
              createElement(Stage, {
                entry: { kind: "missing" },
                holdReady: false,
              }),
            ),
          );
        },
      };
    },
  };
}
