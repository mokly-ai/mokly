import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { createElement } from "react";
import type { ReactNode } from "react";

import type { ApiReason } from "../../api/reasons";
import type { Project } from "../../api/types";
import { apiFailure } from "../api-responses";
import { session } from "../session/fixture";
import { registerViewerModules } from "../viewer/viewer-modules";

/**
 * The project routes in a DOM, with the real session provider and API client
 * over this file's own `fetch`, which the client takes when its module first
 * loads. A test sets what the API answers.
 */
registerViewerModules();

/** What the API answers: a value, or the reason of a refusal. */
export const answers = {
  session: "unauthenticated" as "signed-in" | ApiReason,
  project: "ready" as "ready" | ApiReason,
};

/** Every API request, which a test empties before it starts. */
export const requests: { path: string; credentials: string }[] = [];

/** The public project that the API answers with. */
export const project: Project = {
  id: "01994f10-0000-7000-8000-000000000022",
  workspaceId: "01994f10-0000-7000-8000-000000000044",
  workspaceSlug: "acme",
  canonicalWorkspaceSlug: "acme",
  slug: "web",
  canonicalSlug: "web",
  name: "Web",
  repository: "acme/web",
  repositoryConnected: true,
  defaultBranch: "main",
  configPath: "mokly.config.json",
  visibility: "public",
  requireApproval: false,
  canAdmin: false,
  canComment: true,
  publishingAllowed: true,
  automaticBuilds: false,
  buildsAvailable: false,
  canRequestBuilds: false,
  canStartAgents: false,
  agentMinutesSpent: null,
  version: 1,
} as Project;

function json(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

function answer(answered: "signed-in" | "ready" | ApiReason, value: unknown) {
  if (answered === "signed-in" || answered === "ready")
    return json(200, JSON.stringify(value));
  const { status, body } = apiFailure(answered);
  return json(status, body);
}

globalThis.fetch = async (input: RequestInfo | URL) => {
  const request = input instanceof Request ? input : new Request(input);
  const { pathname } = new URL(request.url);
  requests.push({ path: pathname, credentials: request.credentials });
  if (pathname.endsWith("/session")) {
    if (request.method !== "DELETE")
      return answer(answers.session, session(false));
    answers.session = "unauthenticated";
    return new Response(null, { status: 204 });
  }
  return answer(answers.project, project);
};

/** The page at `address`, with its providers. */
export async function provided(children: ReactNode) {
  const { SessionProvider } = await import("../../session/context");
  const { ConfigurationProvider } =
    await import("../../data/configuration-provider");
  return createElement(SharedUiThemeProvider, {
    theme: paletteUiTheme("light"),
    children: createElement(ConfigurationProvider, {
      children: createElement(SessionProvider, { children }),
    }),
  });
}
