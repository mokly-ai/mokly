import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { render, screen, waitFor } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import type { Configuration } from "../../../api/types";
import { ConfigurationProvider } from "../../../data/configuration-provider";
import type { EntryMode } from "../../../screens/account/entry-copy";
import { apiFailure } from "../../api-responses";

/*
 * Sign in and sign up in a DOM, inside the frame that the app's root mounts:
 * the theme, the toast stack at the bottom centre, the configuration answer
 * and the session. The API client's middleware answers the session read as
 * signed out, the configuration read with `account` as the shared account,
 * and every write with the next answer of its operation. The importing test
 * resolves Expo Router to the press doubles before it loads the screen.
 */

/** The address each entry screen in these tests returns to. */
export const returnTo = "/acme/website";

/** One write the screen sent: its operation and its JSON body. */
export interface Sent {
  operation: string;
  body: unknown;
}

/** The API's refusal for one reason, with a `Retry-After` where one is given. */
export function refusal(reason: ApiReason, retryAfter?: number): Response {
  const { status, body } = apiFailure(reason);
  const headers = new Headers({ "content-type": "application/json" });
  if (retryAfter !== undefined) headers.set("retry-after", String(retryAfter));
  return new Response(body, { status, headers });
}

/**
 * Answer the page's reads and record its writes. Each write takes the next
 * answer that `writes` holds for its operation, which can be held open.
 */
export function answering(
  t: TestContext,
  writes: Record<string, (Response | Promise<Response>)[]>,
  account?: string,
): Sent[] {
  const sent: Sent[] = [];
  const middleware: Middleware = {
    async onRequest({ request, schemaPath }) {
      if (schemaPath === "/v1/session") return refusal("unauthenticated");
      if (schemaPath === "/v1/configuration") {
        const answer: Configuration = {
          github: true,
          google: false,
          billing: false,
          agentLogins: false,
          branchSandboxes: false,
          previewPassword: account === undefined ? null : { account },
          signUps: true,
          agentMessages: true,
          notice: null,
        };
        return Response.json(answer);
      }
      sent.push({ operation: schemaPath, body: await request.clone().json() });
      const answer = writes[schemaPath]?.shift();
      if (answer === undefined)
        throw new Error(`[app/tests] the entry sent ${schemaPath}`);
      return answer;
    },
  };
  api.use(middleware);
  t.after(() => api.eject(middleware));
  return sent;
}

/**
 * Mount the entry screen of `first` and wait until it no longer waits for
 * its configuration answer. `leave` moves the page to a page that is no entry
 * screen, under the same root, and `unmount` closes the page with its root.
 */
export async function entryPage(first: EntryMode) {
  const { EntryScreen } = await import("../../../screens/account/entry-screen");
  const { SessionProvider } = await import("../../../session/context");
  const tree = (mode: EntryMode | undefined) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ToastProvider, {
        placement: "bottom-center",
        children: createElement(
          ConfigurationProvider,
          null,
          createElement(
            SessionProvider,
            null,
            mode === undefined
              ? createElement("main", null, "Elsewhere")
              : createElement(EntryScreen, { key: mode, mode, returnTo }),
          ),
        ),
      }),
    });
  const view = render(tree(first));
  await waitFor(
    () =>
      assert.equal(document.querySelector('[aria-busy="true"]') === null, true),
    { timeout: 10_000 },
  );
  return {
    leave: () => view.rerender(tree(undefined)),
    unmount: () => view.unmount(),
  };
}

/**
 * The tab's own page, for a test that lets a start answer: each address the
 * tab is sent to and each stop of a trip go into `sent`, after the requests
 * the screen sent before them. The reader prefers reduced motion, so a busy
 * control's spinner holds still and React settles while a start waits.
 */
export function recordTab(sent: Sent[]): void {
  Object.defineProperty(window.location, "assign", {
    configurable: true,
    value: (address: string) =>
      void sent.push({ operation: "leave", body: address }),
  });
  Object.defineProperty(window, "stop", {
    configurable: true,
    value: () => void sent.push({ operation: "stop", body: null }),
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
}

/** One of the screen's actions, by its whole label. */
export function action(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

/** What the toast stack shows: each toast's role and its words. */
export function toasts(): { role: string | null; text: string }[] {
  return [
    ...document.querySelectorAll(
      '[role="region"][aria-label="Notifications"] > [role]',
    ),
  ].map((toast) => ({
    role: toast.getAttribute("role"),
    text: toast.textContent ?? "",
  }));
}

/** What the stack's assertive and polite live regions hold now. */
export function spoken(): { assertive: string; polite: string } {
  const text = (politeness: string) =>
    document.querySelector(`[aria-live="${politeness}"]`)?.textContent ?? "";
  return { assertive: text("assertive"), polite: text("polite") };
}
