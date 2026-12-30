import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import {
  act,
  createEvent,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { heldUploads } from "../../data/upload-double";

import {
  accepted,
  bodies,
  busy,
  drawOwnSession,
  fieldText,
  heldApi,
  reduceMotion,
} from "./own-session";

/*
 * The files of the composer in a DOM: each way that a file joins the message,
 * what holds Send, and what a send gives. Expo Router resolves to the press
 * doubles, and `@mokly/ui`, which exports only its ES modules, to them.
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

const field = () => screen.getByRole("textbox", { name: "Message Claude" });
const write = (value: string) =>
  fireEvent.change(field(), { target: { value } });
const sendWaits = () =>
  screen.getByTestId("agent-send").getAttribute("aria-disabled") === "true";

async function press(name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

async function send(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId("agent-send"));
  });
}

async function pick(...files: File[]): Promise<void> {
  await act(async () => {
    fireEvent.change(screen.getByTestId("agent-files"), { target: { files } });
  });
}

/** Paste into the field. Return whether the browser may write the text too. */
async function paste(text: string, ...files: File[]): Promise<boolean> {
  let writes = false;
  await act(async () => {
    writes = fireEvent.paste(field(), {
      clipboardData: { files, getData: () => text },
    });
  });
  return writes;
}

/** Send one drag event that carries files, or a text. */
async function drag(
  kind: "dragEnter" | "dragLeave" | "dragOver" | "drop",
  target: Element,
  files: File[] = [],
  types = ["Files"],
): Promise<Event> {
  const event = createEvent[kind](target, {
    dataTransfer: { types, files, dropEffect: "copy" },
  });
  await act(async () => {
    fireEvent(target, event);
  });
  return event;
}

/** The name, the detail and the controls of each chip over the field. */
function chips(): string[][] {
  const list = screen.queryByRole("list", { name: "Attachments" });
  if (list === null) return [];
  return within(list)
    .getAllByRole("listitem")
    .map((chip) => [
      chip.querySelector(".mbk-agent-attachment-name")?.textContent ?? "",
      chip.querySelector(".mbk-agent-attachment-detail")?.textContent ?? "",
      ...within(chip)
        .getAllByRole("button")
        .map((control) => control.getAttribute("aria-label") ?? ""),
    ]);
}

const text = (name: string, content = "hi") => new File([content], name);

test("each file uploads at once, Send waits for every upload and for text, and a send gives the IDs in order and clears the chips", async (t) => {
  reduceMotion(t);
  const uploads = heldUploads(t);
  const api = heldApi(t);
  await drawOwnSession();
  await pick(text("a.log"), text("b.log"));
  assert.equal(uploads.length, 2);
  write("Read these");
  assert.equal(sendWaits(), true);
  await act(async () => uploads[0]?.progress(42, 100));
  const [ring] = screen.getAllByRole("progressbar", { name: "Uploading" });
  assert.equal(ring?.getAttribute("aria-valuenow"), "42");

  await act(async () => uploads[1]?.accept("b"));
  assert.equal(sendWaits(), true);
  await act(async () => uploads[0]?.accept("a"));
  assert.equal(sendWaits(), false);
  write(" ");
  assert.equal(sendWaits(), true);

  write("Read these");
  await send();
  await api.arrived(1);
  await act(async () => api.answer(busy()));
  await waitFor(() =>
    assert.equal(
      screen.getByTestId("agent-send").getAttribute("aria-label"),
      "Try again",
    ),
  );
  assert.equal(fieldText(), "Read these");
  assert.equal(chips().length, 2, "a refused send keeps the files");
  await send();
  await api.arrived(2);
  await act(async () => api.answer(accepted(9)));
  await waitFor(() => assert.deepEqual(chips(), []));
  assert.equal(fieldText(), "");
  const message = {
    body: "Read these",
    attachments: ["a", "b"],
    model: "opus",
    effort: "high",
  };
  assert.deepEqual(await bodies(api.requests), [message, message]);
});

test("a failed upload holds Send until Try again uploads it, and a file above 64 MB never uploads and offers Remove only", async (t) => {
  reduceMotion(t);
  const uploads = heldUploads(t);
  await drawOwnSession();
  write("Look");
  await pick(text("a.log"));
  await act(async () => uploads[0]?.answer(503, {}));
  assert.equal(sendWaits(), true, "the failed upload alone holds the send");
  const film = text("film.mov");
  Object.defineProperty(film, "size", { value: 64_000_001 });
  await pick(film);
  assert.equal(uploads.length, 1);
  assert.deepEqual(chips(), [
    ["a.log", "Upload failed", "Upload a.log again", "Remove a.log"],
    ["film.mov", "Larger than 64 MB", "Remove film.mov"],
  ]);
  assert.ok(
    screen.getByText("a.log: Upload failed. film.mov: Larger than 64 MB"),
  );
  await press("Upload a.log again");
  assert.equal(uploads.length, 2);
  await act(async () => uploads[1]?.accept("a"));
  assert.deepEqual(chips()[0], ["a.log", "2 bytes", "Remove a.log"]);
  assert.equal(sendWaits(), true);
  await press("Remove film.mov");
  assert.equal(sendWaits(), false);
});

test("a send whose file is a day old stays busy while the file uploads again, and Remove stops it", async (t) => {
  reduceMotion(t);
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const uploads = heldUploads(t);
  const api = heldApi(t);
  await drawOwnSession();
  write("Look");
  await pick(text("a.log"));
  await act(async () => uploads[0]?.accept("a"));
  t.mock.timers.setTime(24 * 60 * 60 * 1_000);
  await send();
  const busySend = () =>
    screen.getByTestId("agent-send").getAttribute("aria-busy") === "true";
  assert.equal(busySend(), true);
  assert.equal(field().hasAttribute("readonly"), true);
  assert.ok(screen.getByRole("progressbar", { name: "Uploading" }));
  await press("Remove a.log");
  assert.equal(uploads[1]?.aborted, true);
  assert.equal(busySend(), false);
  assert.equal(sendWaits(), false);
  assert.equal(fieldText(), "Look");
  assert.equal(api.requests.length, 0);
});

test("Remove stops the upload of its file and ends its wait", async (t) => {
  reduceMotion(t);
  const uploads = heldUploads(t);
  await drawOwnSession();
  write("Look");
  await pick(text("a.log"));
  await press("Remove a.log");
  assert.equal(uploads[0]?.aborted, true);
  assert.deepEqual(chips(), []);
  assert.equal(sendWaits(), false);
});

test("a long pasted text and a pasted picture become numbered files, and a short text goes into the field", async (t) => {
  reduceMotion(t);
  heldUploads(t);
  await drawOwnSession();
  const shot = () => new File(["x"], "image.png", { type: "image/png" });
  const names = () => chips().map(([name]) => name);
  const lines = (count: number) => Array(count).fill("x").join("\n");
  assert.equal(await paste("x".repeat(1_999)), true);
  assert.equal(await paste(lines(39) + "\n"), true, "39 lines and their end");
  assert.equal(await paste("words", shot()), true, "a picture of the text");
  assert.deepEqual(names(), []);

  const plan = new File(["x"], "image.pdf", { type: "application/pdf" });
  assert.equal(
    await paste("a label", plan),
    false,
    "a file that is no picture",
  );
  assert.deepEqual(names(), ["image.pdf"]);
  await press("Remove image.pdf");
  assert.equal(await paste("image.png", shot()), false, "a file and its name");
  assert.deepEqual(names(), ["Pasted image.png"]);
  await press("Remove Pasted image.png");
  const copied = [shot(), text("notes.txt")];
  assert.equal(await paste("image.png\nnotes.txt", ...copied), false);
  assert.deepEqual(names(), ["Pasted image.png", "notes.txt"]);
  await press("Remove Pasted image.png");
  await press("Remove notes.txt");

  assert.equal(await paste("x".repeat(2_000)), false);
  assert.equal(await paste(lines(40)), false);
  assert.equal(await paste("", shot()), false);
  assert.equal(await paste("", shot()), false);
  assert.equal(await paste("notes.md", text("notes.md")), false);
  assert.deepEqual(names(), [
    "Pasted text.txt",
    "Pasted text 2.txt",
    "Pasted image.png",
    "Pasted image 2.png",
    "notes.md",
  ]);
});

test("a drop on the composer attaches its files under the drop zone, and a drop beside it opens and attaches nothing", async (t) => {
  reduceMotion(t);
  const uploads = heldUploads(t);
  await drawOwnSession();
  const zone = () => screen.queryByText("Drop files to attach") !== null;
  await drag("dragEnter", field(), [], ["text/plain"]);
  assert.equal(zone(), false, "a dragged text");
  await drag("dragEnter", field());
  await drag("dragEnter", screen.getByTestId("agent-send"));
  await drag("dragLeave", field());
  assert.equal(zone(), true);
  await drag("dragLeave", screen.getByTestId("agent-send"));
  assert.equal(zone(), false);

  const missed = await drag("drop", document.body, [text("a.log")]);
  assert.equal(missed.defaultPrevented, true);
  assert.equal(uploads.length, 0);
  await drag("dragEnter", field());
  await drag("drop", field(), [text("a.log")]);
  assert.equal(zone(), false);
  assert.equal(uploads.length, 1);
});
