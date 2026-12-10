import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import { useViewerCatalogue } from "../../screens/viewer/viewer-catalogue";
import type { ViewerEntry } from "../../viewer/entry";
import { defaultSelection } from "../../viewer/host";
import { repositoryRoot } from "../root";

import { agentBranch } from "./agent-fixtures";
import { project } from "./stage-view-fixtures";

const origin = "https://s-session.catalogues.example";
const screen = "guide";
const generation = "7".repeat(64);

export const sessionPaths = {
  exchange: "/_access",
  index: "/mokly-viewer/index.json",
  detail: `/mokly-viewer/entries/${screen}.json`,
  descriptor: "/mokly-viewer/live.json",
  events: "/mokly-viewer/events",
};

function fixture(name: string): unknown {
  return JSON.parse(
    readFileSync(`${repositoryRoot}/docs/protocol/fixtures/${name}`, "utf8"),
  );
}

function member(value: unknown, key: string): unknown {
  assert.ok(typeof value === "object" && value !== null);
  return Reflect.get(value, key);
}

const index = fixture("catalogue-v10.json");
assert.ok(typeof index === "object" && index !== null);
const liveIndex = { ...index, live: { generation } };
const detail = member(
  member(fixture("entry-details-v4.json"), "current"),
  screen,
);
const descriptor = {
  schemaVersion: 3,
  generation,
  render: { token: "session-render-token" },
};

const live: ViewerEntry = {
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
const selection = { ...defaultSelection, screen, viewport: "desktop" } as const;

async function loadStage() {
  // The app's Node test runtime loads its modules as CommonJS. Resolve the
  // real viewer and its packages through their ESM exports. Expo Router
  // needs its own runtime, so resolve it to the existing router double.
  const router = new URL("../press-doubles.ts", import.meta.url).href;
  const modules = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "expo-router")
        return { url: router, shortCircuit: true };
      return next(
        specifier,
        specifier.startsWith("@mokly/") &&
          !context.conditions.includes("import")
          ? { ...context, conditions: [...context.conditions, "import"] }
          : context,
      );
    },
  });
  const { ViewerHost } = await import("../../viewer/published.web").finally(
    () => modules.deregister(),
  );
  return function Stage({
    entry,
    holdReady,
  }: {
    entry: ViewerEntry;
    holdReady: boolean;
  }) {
    const catalogue = useViewerCatalogue(project, entry, holdReady);
    return createElement(ViewerHost, {
      catalogue: catalogue.hosted,
      selection,
      status: catalogue.state.read.status === "ready" ? "ready" : "loading",
      theme: "light",
      holdReady,
    });
  };
}

interface SessionOptions {
  confirmation?: Promise<void>;
  renewal?: Promise<void>;
  unauthorizedOnce?: string[];
  detailStatus?: number;
}

/** The real stage and viewer read one fake session host through Fetch. */
export function liveSession(t: TestContext, options: SessionOptions = {}) {
  let grants = 0;
  let cookie = false;
  let confirming = true;
  const unauthorized = new Set(options.unauthorizedOnce);
  const order: string[] = [];
  const requests: { path: string; credentials?: RequestCredentials }[] = [];
  const host: Middleware = {
    onRequest({ schemaPath, params }) {
      assert.equal(
        schemaPath,
        "/v1/projects/{projectId}/agent-branches/{branchId}/screen-grants",
      );
      assert.deepEqual(params.path, {
        projectId: "project",
        branchId: "agent-branch",
      });
      order.push("grant");
      grants += 1;
      // Bound the failure case if the stage starts remounting on every error.
      if (grants > 4) return new Response(null, { status: 503 });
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
    assert.equal(url.origin, origin);
    const path = url.pathname;
    order.push(path);
    requests.push({ path, credentials: init?.credentials });

    async function respond() {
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
    async showTab(state: DocumentVisibilityState) {
      visibility = state;
      await act(async () =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
    },
    async mount(holdReady = false) {
      const Stage = await loadStage();
      const view = render(createElement(Stage, { entry: live, holdReady }));
      await act(async () => undefined);
      return {
        ...view,
        viewer: () => view.container.querySelector("[data-mkc-viewer-host]"),
        shell: () => view.container.querySelector("[data-mokly-shell]"),
        async show() {
          await act(async () =>
            view.rerender(
              createElement(Stage, { entry: live, holdReady: false }),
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
