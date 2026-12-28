import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import type { AgentAttachment } from "../../../data/agent-attachments";

import { failedTurn, reader } from "./failed-turn-fixture";

/*
 * The files under a sent message in a DOM: which chips draw a picture and
 * open it, and what Try again sends. The browser's picture decoder is a
 * double, because the DOM has none.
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

const sent = (
  attachmentId: string,
  name: string,
  mediaType: AgentAttachment["mediaType"],
): AgentAttachment => ({ attachmentId, name, mediaType, sizeBytes: 184_000 });

const files = [
  sent("shot", "shot.png", "image/png"),
  sent("gone", "gone.png", "image/png"),
  sent("page", "page.html", "text/plain; charset=utf-8"),
];

/** Decode every picture as 4000 by 2000 pixels. */
function decoding(t: TestContext): void {
  const canvas = HTMLCanvasElement.prototype;
  t.mock.method(canvas, "getContext", () => ({ drawImage: () => undefined }));
  t.mock.method(canvas, "toDataURL", function (this: HTMLCanvasElement) {
    return `data:image/webp,${this.width}x${this.height}`;
  });
  Object.assign(globalThis, {
    createImageBitmap: () =>
      Promise.resolve({ width: 4_000, height: 2_000, close: () => undefined }),
  });
  t.after(() => Reflect.deleteProperty(globalThis, "createImageBitmap"));
}

test("only a picture that loads draws a thumbnail and opens larger, a failed one and other files open nothing, and Try again sends the files again", async (t) => {
  decoding(t);
  const { SessionLog } = await import("../../../viewer/agent/log");
  const read: string[] = [];
  const resent: unknown[] = [];
  const events = failedTurn(null).map((event) =>
    event.kind === "message" && event.messageId === "m1"
      ? { ...event, attachments: files }
      : event,
  );
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(SessionLog, {
        events,
        readerId: reader.id,
        onRetry: (messages) => resent.push(messages),
        readAttachment: (id) => {
          read.push(id);
          return id === "gone"
            ? Promise.reject(new Error("gone"))
            : Promise.resolve(new Blob(["x"]));
        },
      }),
    }),
  );
  const list = screen.getByRole("list", { name: "Attachments" });
  await waitFor(() => assert.ok(list.querySelector("img")));
  assert.deepEqual(read, ["shot", "gone"], "no read of a file with no picture");
  assert.deepEqual(
    [...list.querySelectorAll("img")].map((image) => image.getAttribute("src")),
    ["data:image/webp,256x128"],
  );
  const pictures = within(list).getAllByRole("button");
  assert.deepEqual(
    pictures.map((chip) => chip.textContent),
    ["shot.png184 KB"],
  );

  await act(async () => {
    fireEvent.click(pictures[0] as HTMLElement);
  });
  const larger = await screen.findByRole("img", { name: "shot.png" });
  await waitFor(() =>
    assert.equal(larger.getAttribute("src"), "data:image/webp,2048x1024"),
  );
  assert.ok(screen.getByRole("heading", { name: "shot.png" }));
  await act(async () => {
    fireEvent.click(screen.getByTestId("close-agent-picture"));
  });
  assertSameElement(screen.queryByRole("img", { name: "shot.png" }), null);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.deepEqual(resent, [
    [
      { body: "Change the hero button", context: null, attachments: files },
      { body: "Also update the footer", context: null },
    ],
  ]);
});
