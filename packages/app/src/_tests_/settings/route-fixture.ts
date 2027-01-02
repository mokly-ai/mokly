import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../api/client";
import type { Project, Workspace } from "../../api/types";
import { settingsPath } from "../../navigation/paths";
import type { SurfaceId } from "../../settings/panes";
import { apiFailure } from "../api-responses";
import { ConfiguredPage } from "../data/configured-page";
import { project } from "../screens/app-route-fixture";
import { session } from "../session/fixture";

/*
 * A durable settings route over an API whose reads a test can fail or hold.
 * Import `../dom`, `../app-page` and `../tab-history` before it.
 */

export const acme = {
  id: project.workspaceId,
  slug: "acme",
  name: "Acme",
  plan: "team",
  role: "owner",
  githubInstallationState: "connected",
} as Workspace;
export const billing = settingsPath({ pane: "billing", workspaceSlug: "acme" });
export const viewer = "/acme/web/branches/main?tag=new";
export const wide = 1280;
export const narrow = 390;
export const home = "projects";

type Read = "session" | "workspaces" | "by-slug" | "projects";

export function resize(width: number) {
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: width,
  });
  act(() => void window.dispatchEvent(new Event("resize")));
}

/**
 * The API of an owner, or of another reader of `workspace`, which holds
 * `projects`. A read can fail or wait, and `reads` lists each one.
 */
export function backend(
  t: TestContext,
  workspace: Workspace = acme,
  projects: readonly Project[] = [project],
) {
  const reads: Read[] = [];
  const failing = new Set<Read>();
  const held = new Map<Read, PromiseWithResolvers<void>>();
  const page = (items: readonly unknown[]) =>
    Response.json({ items, nextCursor: null });
  const answers = new Map<string, [Read, () => Response]>([
    ["/v1/session", ["session", () => Response.json(session(true))]],
    ["/v1/workspaces", ["workspaces", () => page([workspace])]],
    [
      "/v1/workspaces/by-slug/{workspaceSlug}",
      ["by-slug", () => Response.json(workspace)],
    ],
    [
      "/v1/workspaces/{workspaceId}/projects",
      ["projects", () => page(projects)],
    ],
  ]);
  const http: Middleware = {
    async onRequest({ schemaPath }) {
      const known = answers.get(schemaPath);
      if (!known) return new Promise<Response>(() => undefined);
      const [read, answer] = known;
      reads.push(read);
      // An endless loop of reads stops here, so a test can count them.
      if (reads.filter((made) => made === read).length > 9)
        return new Promise<Response>(() => undefined);
      await held.get(read)?.promise;
      if (!failing.has(read)) return answer();
      const { status, body } = apiFailure("unavailable");
      return new Response(body, { status });
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  return {
    reads,
    failing,
    /** Hold a read until the test lets it go. */
    hold: (read: Read) => {
      const gate = Promise.withResolvers<void>();
      held.set(read, gate);
      return () => {
        held.delete(read);
        gate.resolve();
      };
    },
  };
}

export const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 30; turn += 1)
      await new Promise((done) => setTimeout(done));
  });

/** Open a route of `named`, the workspace and the project in its path. */
export async function openRoute(
  address: string,
  pane: SurfaceId = "billing",
  named: { workspaceSlug?: string; projectSlug?: string } = {
    workspaceSlug: "acme",
  },
) {
  const { SettingsRoute } = await import("../../settings/layer-screen");
  const { SessionProvider } = await import("../../session/context");
  const { DirtyProvider } = await import("../../settings/dirty");
  window.history.replaceState({ id: "entry" }, "", address);
  const route = render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionProvider, {
        children: createElement(DirtyProvider, {
          children: createElement(SettingsRoute, { pane, ...named }),
        }),
      }),
    }),
    { wrapper: ConfiguredPage },
  );
  await settle();
  return route;
}

export const address = () => window.location.pathname + window.location.search;
export const failures = () => screen.queryAllByText("Settings couldn’t load");

/** Press the retry of the one failure on screen. */
export async function tryAgain() {
  assert.equal(failures().length, 1);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settle();
}
