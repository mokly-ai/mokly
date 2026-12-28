import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { reduceMotion } from "../agent/own-session";

import {
  accept,
  answering,
  drag,
  drawDialog,
  field,
  limited,
  pick,
  png,
  press,
  ready,
  said,
  send,
  shot,
  write,
} from "./feedback-fixtures";

/*
 * The Send feedback dialog: what holds Send, each way of attaching files, and
 * how each send ends.
 */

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
  await ready();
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
  assertSameElement(screen.queryByText("screen.mov"), null);
  await ready();
});

test("a send above the daily limit keeps the message and its files, and says when it can go", async (t) => {
  reduceMotion(t);
  const sent = answering(t, [() => limited(17_000), accept]);
  const { closes } = await drawDialog();
  write("One more thing");
  await pick(shot());
  await screen.findByText("shot.png");
  await ready();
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

test("the wait of the daily limit stands while the reader adds a file", async (t) => {
  reduceMotion(t);
  answering(t, [() => limited(17_000)]);
  await drawDialog();
  write("One more thing");
  await press();
  const wait = "You’ve sent 30 messages today. Try again in 5 hours.";
  await screen.findByText(wait);
  await pick(shot());
  assert.ok(screen.getByText(wait), "while the dialog reads the file");
  await ready();
  assert.ok(screen.getByText(wait));
  assert.equal(send().label, "Try again");
});

test("a refused file is said, and the removal of a file stops its read", async (t) => {
  reduceMotion(t);
  t.mock.method(FileReader.prototype, "readAsDataURL", () => {});
  const stops = t.mock.method(FileReader.prototype, "abort");
  await drawDialog();
  await pick(new File(["x"], "screen.mov"), shot());
  assert.equal(
    screen.getByText("screen.mov: Can’t send this type").role,
    "status",
  );
  assert.equal(stops.mock.callCount(), 0);
  fireEvent.click(screen.getByRole("button", { name: "Remove shot.png" }));
  assert.equal(stops.mock.callCount(), 1);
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
  assertSameElement(cover(), null, "dragged text shows no zone");
  assert.equal(drag("drop", [], ["text/plain"]).defaultPrevented, false);

  drag("dragenter");
  drag("dragenter");
  drag("dragleave");
  assert.ok(cover(), "the drag moved from one element to another");
  drag("dragleave");
  assertSameElement(cover(), null, "the drag left the window");

  drag("dragenter");
  assert.equal(drag("dragover").defaultPrevented, true);
  assert.equal(drag("drop", [shot()]).defaultPrevented, true);
  assertSameElement(cover(), null);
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

test("files keep the order and the names that the reader gave them while the dialog reads", async (t) => {
  reduceMotion(t);
  const reads = t.mock.method(FileReader.prototype, "readAsDataURL");
  await drawDialog();
  write("Three at once");
  const image = () => new File([png], "image.png", { type: "image/png" });
  const paste = () =>
    fireEvent.paste(field(), {
      clipboardData: { types: ["Files"], files: [image()] },
    });
  const large = new File(["x"], "large.txt");
  Object.defineProperty(large, "size", { value: 6_999_990 });
  paste();
  paste();
  drag("drop", [large]);
  const names = () =>
    [...screen.getByRole("list", { name: "Attachments" }).children].map(
      (item) => item.querySelector("button")?.getAttribute("aria-label"),
    );
  assert.deepEqual(names(), [
    "Remove Pasted image.png",
    "Remove Pasted image 2.png",
    "Remove large.txt",
  ]);
  assert.equal(send().disabled, true, "the dialog still reads");
  assert.ok(screen.getByText("Over 7 MB in total"));
  await waitFor(() => assert.equal(reads.mock.callCount(), 2));

  fireEvent.click(
    screen.getByRole("button", { name: "Remove Pasted image.png" }),
  );
  await ready();
  assert.equal(reads.mock.callCount(), 3, "the removal made room for it");
  assert.deepEqual(names(), ["Remove Pasted image 2.png", "Remove large.txt"]);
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
    await pick(shot());
    await ready();
    await press();
    assert.ok(screen.getByText("Sending…"));
    const remove = screen.getByRole("button", { name: "Remove shot.png" });
    assert.equal((remove as HTMLButtonElement).disabled, true);
    await waitFor(() => assert.equal(gates.length, 1));
    leave();
    await act(async () => gates.pop()?.(answer));
    await said(words);
    assert.equal(closes.length, 0);
  }
});

// The close undoes the dialog's history entry, and the browser takes the
// dialog's address away a moment later, so the dialog still stands then.
// Catches an end that only the leaving dialog shows, and a second close,
// which would undo one more entry.
test("a send that ends between the dialog's close and its unmount says its end, and the dialog closes once", async (t) => {
  reduceMotion(t);
  const gates: ((answer: Response) => void)[] = [];
  const gate = () => new Promise<Response>((resolve) => gates.push(resolve));
  answering(t, [gate, gate]);
  for (const [answer, words] of [
    [limited(60), "Your feedback wasn’t sent"],
    [accept(), "Feedback sent"],
  ] as const) {
    const { closes, leave } = await drawDialog();
    write("A slow one");
    await press();
    await waitFor(() => assert.equal(gates.length, 1));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    assert.equal(closes.length, 1);
    await act(async () => gates.pop()?.(answer));
    leave();
    await said(words);
    assert.equal(closes.length, 1);
  }
});
