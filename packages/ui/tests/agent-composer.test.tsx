import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import {
  AgentComposer,
  AgentDropZone,
  AgentModelFace,
  AgentPopoverStatus,
  type AgentComposerFrame,
} from "../src/agent-composer/agent-composer.js";

import { assertSameElement } from "./dom-assertions.js";

function composer(frame: AgentComposerFrame, popover?: string) {
  return (
    <AgentComposer
      attach={<button type="button">Attach files</button>}
      end={
        <>
          <button type="button">Stop</button>
          <button type="button">Send</button>
        </>
      }
      field={<textarea aria-label="Message Claude" />}
      frame={frame}
      model={<button type="button">Model and effort</button>}
      popover={
        popover === undefined ? undefined : (
          <AgentPopoverStatus>{popover}</AgentPopoverStatus>
        )
      }
    />
  );
}

/** The class of each element from the frame's root down to the field. */
function frameClasses(field: Element): string[] {
  const classes: string[] = [];
  for (
    let element = field.parentElement;
    element && element !== document.body;
    element = element.parentElement
  )
    if (element.parentElement !== document.body || element.className)
      classes.unshift(element.className);
  return classes.filter(Boolean);
}

test("the composer holds the field over the foot, with the clip, the model menu and the end controls in order", () => {
  render(composer("panel"));
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  const foot = field.nextElementSibling!;
  assert.deepEqual(
    [...foot.querySelectorAll("button")].map((button) => button.textContent),
    ["Attach files", "Model and effort", "Stop", "Send"],
  );
  assertSameElement(
    screen.getByRole("button", { name: "Send" }).parentElement,
    foot.lastElementChild,
  );
});

test("each frame draws the panel's inset and the box, the box alone, or neither", () => {
  const frames: Record<AgentComposerFrame, string[]> = {
    panel: [],
    box: [],
    plain: [],
  };
  for (const frame of ["panel", "box", "plain"] as const) {
    const { unmount } = render(composer(frame));
    frames[frame] = frameClasses(
      screen.getByRole("textbox", { name: "Message Claude" }),
    );
    unmount();
  }
  assert.deepEqual(frames, {
    panel: ["mbk-agent-composer mbk-reset", "mbk-agent-composer-box mbk-reset"],
    box: ["mbk-agent-composer-box mbk-reset"],
    plain: ["mbk-agent-composer-plain mbk-reset"],
  });
});

test("the clip's popover stands beside the clip, and its line is a status", () => {
  const { rerender } = render(composer("panel", "Coming soon"));
  const clip = screen.getByRole("button", { name: "Attach files" });
  const status = screen.getByRole("status");
  assert.equal(status.textContent, "Coming soon");
  assertSameElement(status.parentElement?.previousElementSibling, clip);
  rerender(composer("panel"));
  assert.equal(screen.queryByRole("status"), null);
  assert.equal(clip.nextElementSibling, null);
});

test("the model menu's face gives the model, then its effort, then the host's chevron", () => {
  const { container } = render(
    <AgentModelFace
      chevron={<svg data-glyph="chevron" />}
      effort="High"
      model="Opus"
    />,
  );
  const face = container.firstElementChild!;
  assert.deepEqual(
    [...face.children].map((part) => [
      part.textContent,
      part.getAttribute("aria-hidden"),
    ]),
    [
      ["Opus", null],
      ["High", null],
      ["", "true"],
    ],
  );
});

test("the attachments stand over the field, and the drop zone covers the frame after its foot only while it shows", () => {
  const frame = (drop: boolean) => (
    <AgentComposer
      attachments={<ul aria-label="Attachments" />}
      drop={
        drop ? (
          <AgentDropZone glyph={<svg />} label="Drop files to attach" />
        ) : undefined
      }
      field={<textarea aria-label="Message Claude" />}
      frame="box"
    />
  );
  const { rerender } = render(frame(true));
  const field = screen.getByRole("textbox", { name: "Message Claude" });
  const box = field.parentElement!;
  assert.deepEqual(
    [...box.children].map((part) => part.className || part.tagName),
    [
      "UL",
      "TEXTAREA",
      "mbk-agent-composer-foot mbk-reset",
      "mbk-agent-composer-drop mbk-reset",
    ],
  );
  assert.equal(box.lastElementChild?.textContent, "Drop files to attach");
  rerender(frame(false));
  assert.equal(box.querySelector(".mbk-agent-composer-drop"), null);
});
