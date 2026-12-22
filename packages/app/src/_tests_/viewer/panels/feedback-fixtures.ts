import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { ToastProvider } from "@firna/ui/toast";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { createElement } from "react";

import { api, setCsrfToken } from "../../../api/client";
import { apiFailure } from "../../api-responses";

/*
 * What the tests of the Send feedback dialog share: the dialog in a DOM, with
 * its own state and its one write, and what a reader does in it.
 * `@mokly/ui` exports only its ES modules, so it resolves through its
 * `import` condition, and Expo Router resolves to the press doubles.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    if (specifier.startsWith("@mokly/ui/"))
      return next(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return next(specifier, context);
  },
});

export const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
export const shot = () => new File([png], "shot.png", { type: "image/png" });

/** Answer each send with the next of `answers`. Return the sent bodies. */
export function answering(
  t: TestContext,
  answers: (() => Response | Promise<Response>)[],
): unknown[] {
  const sent: unknown[] = [];
  const middleware: Middleware = {
    async onRequest({ request, schemaPath }) {
      assert.equal(schemaPath, "/v1/feedback");
      sent.push(await request.json());
      const answer = answers[sent.length - 1];
      assert.ok(answer, "one more send than the test answers");
      return answer();
    },
  };
  api.use(middleware);
  setCsrfToken("test-token");
  t.after(() => {
    api.eject(middleware);
    setCsrfToken("");
  });
  return sent;
}

export const accept = () => new Response(null, { status: 204 });

export function limited(seconds: number): Response {
  const { status, body } = apiFailure("rate-limited");
  return new Response(body, {
    status,
    headers: {
      "content-type": "application/json",
      "retry-after": String(seconds),
    },
  });
}

/** Draw the dialog. Return how often it closed, and its unmount. */
export async function drawDialog(): Promise<{
  closes: number[];
  leave: () => void;
}> {
  const { FeedbackDialog } = await import("../../../viewer/panels/feedback");
  const closes: number[] = [];
  const tree = (open: boolean) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        ToastProvider,
        null,
        open &&
          createElement(FeedbackDialog, { onClose: () => closes.push(1) }),
      ),
    });
  const { rerender } = render(tree(true));
  return { closes, leave: () => rerender(tree(false)) };
}

export const field = () =>
  screen.getByRole("textbox", {
    name: "What works, what doesn’t, what’s missing?",
  });

export function write(words: string): void {
  fireEvent.change(field(), { target: { value: words } });
}

/** Send's name, and whether it is disabled. */
export function send(): { label: string | null; disabled: boolean } {
  const control = screen.getByTestId("feedback-send");
  return {
    label: control.getAttribute("aria-label"),
    disabled: control.getAttribute("aria-disabled") === "true",
  };
}

/** Wait until the dialog read its files and Send can go. */
export async function ready(): Promise<void> {
  await waitFor(() => assert.equal(send().disabled, false));
}

export async function press(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId("feedback-send"));
  });
}

/** Wait for a toast, which draws its words and announces them. */
export async function said(words: string): Promise<void> {
  assert.equal((await screen.findAllByText(words)).length, 2);
}

/** Pick files with the clip's file picker. */
export async function pick(...files: File[]): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId("feedback-files"), {
      target: { files },
    });
  });
}

/** Send one drag event of files, or of `types`, to the window. */
export function drag(
  kind: string,
  files: File[] = [],
  types = ["Files"],
): Event {
  const event = new Event(kind, { bubbles: true, cancelable: true });
  Object.assign(event, { dataTransfer: { types, files, dropEffect: "none" } });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}
