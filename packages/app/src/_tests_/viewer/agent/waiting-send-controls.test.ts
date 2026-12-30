import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { act, fireEvent, screen } from "@testing-library/react";

import { heldUploads } from "../../data/upload-double";
import { registerViewerModules } from "../viewer-modules";

import {
  drawOwnSession,
  fieldText,
  heldApi,
  reduceMotion,
} from "./own-session";

/* The composer in a DOM while a send waits for the new upload of an old file. */
registerViewerModules();

const press = (control: HTMLElement) =>
  act(async () => {
    fireEvent.click(control);
  });
const send = () => screen.getByTestId("agent-send");
const busy = () => send().getAttribute("aria-busy") === "true";

/** Draw the reader's session, and send a message whose file is a day old. */
async function waitingSend(t: TestContext, activity: "idle" | "running") {
  reduceMotion(t);
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const uploads = heldUploads(t);
  const api = heldApi(t);
  await drawOwnSession(activity);
  const name = activity === "running" ? /Steer|Message/ : "Message Claude";
  const field = screen.getByRole("textbox", { name });
  fireEvent.change(field, { target: { value: "Look" } });
  await act(async () => {
    fireEvent.change(screen.getByTestId("agent-files"), {
      target: { files: [new File(["hi"], "a.log")] },
    });
  });
  await act(async () => uploads[0]?.accept("a"));
  t.mock.timers.setTime(24 * 60 * 60 * 1_000);
  await press(send());
  assert.equal(busy(), true);
  return { uploads, api, field };
}

test("Send stays busy and the text still while the file uploads again, and Remove stops the send", async (t) => {
  const { uploads, api, field } = await waitingSend(t, "idle");
  assert.equal(field.hasAttribute("readonly"), true);
  assert.ok(screen.getByRole("progressbar", { name: "Uploading" }));
  await press(screen.getByRole("button", { name: "Remove a.log" }));
  assert.equal(uploads[1]?.aborted, true);
  assert.equal(busy(), false);
  assert.equal(send().getAttribute("aria-disabled"), null);
  assert.equal(fieldText(), "Look");
  assert.equal(api.requests.length, 0);
});

test("Stop of the running turn also stops the send, so nothing starts after it", async (t) => {
  const { uploads, api } = await waitingSend(t, "running");
  await press(screen.getByRole("button", { name: "Stop" }));
  await api.arrived(1);
  assert.equal(busy(), false);
  await act(async () => uploads[1]?.accept("new"));
  assert.deepEqual(
    api.requests.map(({ url }) => new URL(url).pathname.split("/").at(-1)),
    ["stop"],
  );
});
