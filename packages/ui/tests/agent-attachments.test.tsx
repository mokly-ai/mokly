import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";

import {
  AgentComposer,
  AgentComposerAttachments,
  type AgentDraftAttachment,
} from "../src/agent-composer/agent-composer.js";
import {
  AgentPictureView,
  AgentPromptAttachments,
  type AgentSentAttachment,
} from "../src/agent-log/agent-log.js";

import { assertSameElement } from "./dom-assertions.js";

const THUMBNAIL = <img alt="" src="data:image/png;base64,AA==" />;

const DRAFT: readonly AgentDraftAttachment[] = [
  {
    key: "shot",
    name: "hero.png",
    size: "184 KB",
    glyph: <svg data-glyph="image" />,
    thumbnail: THUMBNAIL,
    remove: "Remove hero.png",
    state: { kind: "ready" },
  },
  {
    key: "log",
    name: "console.log",
    size: "12 KB",
    glyph: <svg data-glyph="text" />,
    remove: "Remove console.log",
    state: {
      kind: "uploading",
      progress: { done: 0.416, label: "Uploading" },
    },
  },
  {
    key: "trace",
    name: "trace.txt",
    size: "3 KB",
    glyph: <svg data-glyph="text" />,
    remove: "Remove trace.txt",
    state: {
      kind: "failed",
      cause: "Upload failed",
      retry: "Upload trace.txt again",
    },
  },
  {
    key: "video",
    name: "recording.mov",
    size: "212 MB",
    glyph: <svg data-glyph="file" />,
    remove: "Remove recording.mov",
    state: { kind: "failed", cause: "Larger than 64 MB" },
  },
];

/** Each chip of a list: its words and the names of its controls. */
function chips(list: HTMLElement): [string, string[]][] {
  return within(list)
    .getAllByRole("listitem")
    .map((item) => [
      [...item.querySelectorAll(".mbk-agent-attachment-text > span")]
        .map((part) => part.textContent)
        .join(" · "),
      within(item)
        .queryAllByRole("button")
        .map((button) => button.getAttribute("aria-label") ?? ""),
    ]);
}

test("each composer chip gives its file and size, or its cause, with Try again only where a new upload can pass and Remove always", () => {
  const removed: string[] = [];
  const retried: string[] = [];
  render(
    <AgentComposerAttachments
      attachments={DRAFT}
      label="Attachments"
      onRemove={(key) => removed.push(key)}
      onRetry={(key) => retried.push(key)}
      removeGlyph={<svg />}
      retryGlyph={<svg />}
    />,
  );
  const list = screen.getByRole("list", { name: "Attachments" });
  assert.deepEqual(chips(list), [
    ["hero.png · 184 KB", ["Remove hero.png"]],
    ["console.log · 12 KB", ["Remove console.log"]],
    [
      "trace.txt · Upload failed",
      ["Upload trace.txt again", "Remove trace.txt"],
    ],
    ["recording.mov · Larger than 64 MB", ["Remove recording.mov"]],
  ]);
  fireEvent.click(
    screen.getByRole("button", { name: "Upload trace.txt again" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove hero.png" }));
  assert.deepEqual([retried, removed], [["trace"], ["shot"]]);
});

/** A composer that uploads a failed file again and removes a file. */
function LiveComposer() {
  const [files, setFiles] = useState(DRAFT.slice(1, 3));
  return (
    <AgentComposer
      attach={<button type="button">Attach files</button>}
      attachments={
        <AgentComposerAttachments
          attachments={files}
          label="Attachments"
          onRemove={(key) =>
            setFiles((held) => held.filter((file) => file.key !== key))
          }
          onRetry={(key) =>
            setFiles((held) =>
              held.map((file) =>
                file.key === key ? { ...file, state: DRAFT[1]!.state } : file,
              ),
            )
          }
          removeGlyph={<svg />}
          retryGlyph={<svg />}
        />
      }
      field={<textarea aria-label="Message Claude" />}
    />
  );
}

test("a control that goes with its press gives its focus to the next control, and the last one to the clip", () => {
  render(<LiveComposer />);
  const focused = () =>
    document.activeElement?.getAttribute("aria-label") ??
    document.activeElement?.textContent;
  const press = (name: string) => {
    const control = screen.getByRole("button", { name });
    control.focus();
    fireEvent.click(control);
  };
  press("Upload trace.txt again");
  assert.equal(focused(), "Remove trace.txt");
  press("Remove trace.txt");
  assert.equal(focused(), "Remove console.log");
  press("Remove console.log");
  assert.equal(focused(), "Attach files");
});

test("a press on Remove that does not hold the focus leaves the focus in the field", () => {
  render(<LiveComposer />);
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  field.focus();
  fireEvent.click(screen.getByRole("button", { name: "Remove trace.txt" }));
  assertSameElement(document.activeElement, field);
});

test("a composer whose files cannot change disables every control of its chips", () => {
  render(
    <AgentComposerAttachments
      attachments={DRAFT}
      disabled
      label="Attachments"
      onRemove={() => assert.fail("a disabled control removed a file")}
      onRetry={() => assert.fail("a disabled control uploaded a file")}
      removeGlyph={<svg />}
      retryGlyph={<svg />}
    />,
  );
  const controls = screen.getAllByRole("button");
  assert.equal(controls.length, 5);
  for (const control of controls) {
    assert.equal((control as HTMLButtonElement).disabled, true);
    fireEvent.click(control);
  }
});

test("an uploading chip reads its progress as a whole percent, and only that chip has a progress bar", () => {
  render(
    <AgentComposerAttachments
      attachments={DRAFT}
      label="Attachments"
      removeGlyph={<svg />}
      retryGlyph={<svg />}
    />,
  );
  const bars = screen.getAllByRole("progressbar");
  assert.deepEqual(
    bars.map((bar) => [
      bar.getAttribute("aria-label"),
      bar.getAttribute("aria-valuenow"),
      bar.closest("li")?.textContent,
    ]),
    [["Uploading", "42", "console.log12 KB"]],
  );
});

const SENT: readonly AgentSentAttachment[] = [
  {
    key: "shot",
    name: "hero.png",
    size: "184 KB",
    glyph: <svg />,
    thumbnail: THUMBNAIL,
  },
  { key: "log", name: "console.log", size: "12 KB", glyph: <svg /> },
];

test("under a sent message, only a picture's chip opens it, and reports its key", () => {
  const opened: string[] = [];
  render(
    <AgentPromptAttachments
      attachments={SENT}
      label="Attachments"
      onOpen={(key) => opened.push(key)}
    />,
  );
  const list = screen.getByRole("list", { name: "Attachments" });
  assert.deepEqual(
    within(list)
      .getAllByRole("listitem")
      .map((item) => item.firstElementChild?.tagName),
    ["BUTTON", "SPAN"],
  );
  fireEvent.click(
    within(list).getByRole("button", { name: "hero.png 184 KB" }),
  );
  assert.deepEqual(opened, ["shot"]);
});

test("a static depiction links a picture's chip to its larger view, and a chip with no thumbnail stays no control", () => {
  render(
    <AgentPromptAttachments
      attachments={[
        { ...SENT[0]!, href: "/larger" },
        { ...SENT[0]!, key: "lost", thumbnail: undefined, href: "/larger" },
      ]}
      label="Attachments"
    />,
  );
  assert.deepEqual(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ["/larger"],
  );
  assert.equal(screen.queryAllByRole("button").length, 0);
});

test("a chip's thumbnail fills its tile and assistive technology skips it, and the larger view holds the host's picture", () => {
  render(
    <>
      <AgentPromptAttachments attachments={SENT} label="Attachments" />
      <AgentPictureView picture={<img alt="hero.png" src="/hero.png" />} />
    </>,
  );
  const thumbnail = screen.getByRole("button").querySelector("img")!;
  assert.equal(thumbnail.parentElement?.getAttribute("aria-hidden"), "true");
  assert.equal(
    screen.getByRole("img", { name: "hero.png" }).parentElement?.tagName,
    "FIGURE",
  );
});
