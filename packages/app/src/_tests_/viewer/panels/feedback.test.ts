import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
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
import { reduceMotion } from "../agent/own-session";

/*
 * The Send feedback dialog in a DOM, with its own state and its one write.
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

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const shot = () => new File([png], "shot.png", { type: "image/png" });

/** Answer each send with the next of `answers`. Return the sent bodies. */
function answering(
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

const accept = () => new Response(null, { status: 204 });

function limited(seconds: number): Response {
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
async function drawDialog(): Promise<{ closes: number[]; leave: () => void }> {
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

const field = () =>
  screen.getByRole("textbox", {
    name: "What works, what doesn’t, what’s missing?",
  });

function write(words: string): void {
  fireEvent.change(field(), { target: { value: words } });
}

/** Send's name, and whether it is disabled. */
function send(): { label: string | null; disabled: boolean } {
  const control = screen.getByTestId("feedback-send");
  return {
    label: control.getAttribute("aria-label"),
    disabled: control.getAttribute("aria-disabled") === "true",
  };
}

async function press(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId("feedback-send"));
  });
}

/** Wait for a toast, which draws its words and announces them. */
async function said(words: string): Promise<void> {
  assert.equal((await screen.findAllByText(words)).length, 2);
}

/** Pick files with the clip's file picker. */
async function pick(...files: File[]): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId("feedback-files"), {
      target: { files },
    });
  });
}

/** Send one drag event of files, or of `types`, to the window. */
function drag(kind: string, files: File[] = [], types = ["Files"]): Event {
  const event = new Event(kind, { bubbles: true, cancelable: true });
  Object.assign(event, { dataTransfer: { types, files, dropEffect: "none" } });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

test("Send mails the trimmed message with its files in order, then the dialog closes and says so", async (t) => {
  reduceMotion(t);
  const sent = answering(t, [accept]);
  const { closes } = await drawDialog();
  assert.deepEqual(send(), { label: "Send", disabled: true });
  write(" \n ");
  assert.equal(send().disabled, true, "only white space");
  write("  The list jumps  ");
  assert.equal(send().disabled, false);

  await pick(shot(), new File(["hi"], "console.txt"));
  await screen.findByText("console.txt");
  assert.equal(
    screen.getByRole("list", { name: "Attachments" }).children.length,
    2,
  );
  await press();
  await waitFor(() => assert.equal(closes.length, 1));
  assert.deepEqual(sent, [
    {
      message: "The list jumps",
      page: window.location.pathname,
      attachments: [
        { name: "shot.png", content: "iVBORw0KGgo=" },
        { name: "console.txt", content: "aGk=" },
      ],
    },
  ]);
  await said("Feedback sent");
});

test("a refused file holds Send until the reader removes it", async (t) => {
  reduceMotion(t);
  await drawDialog();
  write("See the recording");
  await pick(new File(["x"], "screen.mov"), shot());
  await screen.findByText("Can’t send this type");
  assert.equal(send().disabled, true);
  fireEvent.click(screen.getByRole("button", { name: "Remove screen.mov" }));
  assert.equal(screen.queryByText("screen.mov"), null);
  assert.equal(send().disabled, false);
});

test("a send above the daily limit keeps the message and its files, and says when it can go", async (t) => {
  reduceMotion(t);
  const sent = answering(t, [() => limited(17_000), accept]);
  const { closes } = await drawDialog();
  write("One more thing");
  await pick(shot());
  await screen.findByText("shot.png");
  await press();
  await screen.findByText(
    "You’ve sent 30 messages today. Try again in 5 hours.",
  );
  assert.deepEqual(send(), { label: "Try again", disabled: false });
  assert.equal((field() as HTMLTextAreaElement).value, "One more thing");
  assert.ok(screen.getByText("shot.png"));
  assert.equal(closes.length, 0);

  await press();
  await waitFor(() => assert.equal(closes.length, 1));
  assert.deepEqual(sent[1], sent[0], "Try again sends both again");
});

test("a message above 10,000 characters says so and cannot be sent", async (t) => {
  reduceMotion(t);
  await drawDialog();
  write("😀".repeat(10_000));
  assert.equal(send().disabled, false, "a character is not a UTF-16 unit");
  write("x".repeat(10_001));
  assert.equal(send().disabled, true);
  assert.ok(screen.getByText("Keep the message to 10,000 characters."));
});

test("a drop anywhere in the window attaches the files, and never opens them", async (t) => {
  reduceMotion(t);
  await drawDialog();
  const cover = () => screen.queryByText("Drop files to attach");

  drag("dragenter", [], ["text/plain"]);
  assert.equal(cover(), null, "dragged text shows no zone");
  assert.equal(drag("drop", [], ["text/plain"]).defaultPrevented, false);

  drag("dragenter");
  drag("dragenter");
  drag("dragleave");
  assert.ok(cover(), "the drag moved from one element to another");
  drag("dragleave");
  assert.equal(cover(), null, "the drag left the window");

  drag("dragenter");
  assert.equal(drag("dragover").defaultPrevented, true);
  assert.equal(drag("drop", [shot()]).defaultPrevented, true);
  assert.equal(cover(), null);
  await screen.findByText("shot.png");
});

test("a pasted screenshot becomes a file, and pasted text stays in the field", async (t) => {
  reduceMotion(t);
  await drawDialog();
  const paste = (types: string[], files: File[]) =>
    fireEvent.paste(field(), { clipboardData: { types, files } });
  assert.equal(paste(["text/plain"], []), true, "the field takes the text");
  const image = new File([png], "image.png", { type: "image/png" });
  assert.equal(paste(["Files"], [image]), false);
  await screen.findByText("Pasted image.png");
});

test("a send that ends after the dialog closed says its end and closes nothing", async (t) => {
  reduceMotion(t);
  const gates: ((answer: Response) => void)[] = [];
  const gate = () => new Promise<Response>((resolve) => gates.push(resolve));
  answering(t, [gate, gate]);
  for (const [answer, words] of [
    [accept(), "Feedback sent"],
    [limited(60), "Your feedback wasn’t sent"],
  ] as const) {
    const { closes, leave } = await drawDialog();
    write("A slow one");
    await press();
    assert.ok(screen.getByText("Sending…"));
    await waitFor(() => assert.equal(gates.length, 1));
    leave();
    await act(async () => gates.pop()?.(answer));
    await said(words);
    assert.equal(closes.length, 0);
  }
});
