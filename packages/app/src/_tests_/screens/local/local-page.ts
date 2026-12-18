import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { StrictMode, createElement } from "react";
import type { ComponentType } from "react";

import type { DesktopLocalBridge } from "../../../../../desktop/src/local-bridge";
import { api } from "../../../api/client";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import { SessionProvider } from "../../../session/context";
import { signedIn } from "../../session/signed-in-doubles";
import { setPageAddress } from "../../viewer/local-serve-fixture";
import { registerViewerModules } from "../../viewer/viewer-modules";

/** What the session read answers: a session, no session, or no answer. */
export type SessionAnswer = "signed-in" | "signed-out" | "pending";

/** The reads that the root layout starts on every page. */
const rootReads = ["/v1/session", "/v1/configuration"];

/**
 * Put the page at `pathname` with the desktop bridge, or none as in a
 * browser. Mokly answers the root layout's session read, and its
 * configuration read stays unanswered. It answers the reads that `answers`
 * names with their bodies. Any other request fails the test.
 */
export function localPage(
  t: TestContext,
  pathname: string,
  bridge: DesktopLocalBridge | undefined,
  session: SessionAnswer = "signed-out",
  answers: Readonly<Record<string, unknown>> = {},
) {
  setPageAddress(t, `https://app.example.test${pathname}`);
  window.moklyDesktop = bridge;
  t.after(() => delete window.moklyDesktop);
  const unexpected: string[] = [];
  const apiDouble: Middleware = {
    onRequest({ schemaPath }) {
      if (schemaPath in answers) return Response.json(answers[schemaPath]);
      if (!rootReads.includes(schemaPath)) {
        unexpected.push(schemaPath);
        return Response.json({}, { status: 500 });
      }
      if (schemaPath === "/v1/configuration" || session === "pending")
        return new Promise<Response>(() => undefined);
      return session === "signed-in"
        ? Response.json(signedIn)
        : Response.json(
            { error: { code: "unauthenticated", reason: "unauthenticated" } },
            { status: 401 },
          );
    },
  };
  api.use(apiDouble);
  t.after(() => {
    api.eject(apiDouble);
    assert.deepEqual(unexpected, [], "the page read only what it may");
  });
  const modules = registerViewerModules();
  t.after(() => modules.deregister());
}

/**
 * Render one app route inside the root layout's configuration and session
 * providers, and the theme.
 */
export async function mountRoute(Route: ComponentType) {
  const view = render(
    createElement(StrictMode, {
      children: createElement(ConfigurationProvider, {
        children: createElement(SessionProvider, {
          children: createElement(SharedUiThemeProvider, {
            theme: paletteUiTheme("light"),
            children: createElement(Route),
          }),
        }),
      }),
    }),
  );
  await act(async () => undefined);
  return view;
}

/** Mount `/local` exactly, or the route of every other local address. */
export async function mountLocal(index = false) {
  const { default: Route } = index
    ? await import("../../../../app/local/index")
    : await import("../../../../app/local/[...rest]");
  return mountRoute(Route);
}
