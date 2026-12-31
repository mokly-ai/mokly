import "./dom.js";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CanvasFrame } from "../src/canvas-frame/canvas-frame.js";
import {
  PreviewIframe,
  type FrameRetry,
} from "../src/preview-frame/preview-frame.js";

const UNAVAILABLE =
  '<p class="mbk-empty mbk-reset">This preview is unavailable.</p>';
const ERROR =
  '<p class="mbk-frame-error mbk-reset" role="status">This preview could not be loaded.</p>';

/** A frame whose document failed to load, with that document if it has one. */
function failedFrame(document?: ReactNode, retry?: FrameRetry) {
  return (
    <CanvasFrame
      error
      height={844}
      kind="mobile"
      label="Mobile · Light"
      retry={retry}
      scheme="light"
      width={390}
    >
      {document}
    </CanvasFrame>
  );
}

/** The content of the note that stands in a frame's place. */
function note(markup: string): string | undefined {
  return /<div class="mbk-canvas-frame-note mbk-reset">(.*?)<\/div>/u.exec(
    markup,
  )?.[1];
}

test("a frame without content is unavailable, and a failed load adds its status", () => {
  assert.equal(
    note(renderToStaticMarkup(failedFrame())),
    `${UNAVAILABLE}${ERROR}`,
  );
  render(failedFrame(<i>frame</i>));
  assert.equal(
    screen.getByRole("status").textContent,
    "This preview could not be loaded.",
  );
  assert.equal(screen.queryAllByText("This preview is unavailable.").length, 0);
});

test("a failed load of a static depiction offers Try again as a link", () => {
  assert.equal(
    note(renderToStaticMarkup(failedFrame(<i />, { href: "../loading/" }))),
    '<p class="mbk-frame-error mbk-reset" role="status">This preview could not be loaded. <a class="mbk-empty-link mbk-reset" href="../loading/">Try again</a></p>',
  );
});

test("a frame that an earlier Mokly built names the way on, without Try again", () => {
  render(
    <CanvasFrame
      error={false}
      height={844}
      kind="mobile"
      label="Mobile · Light"
      outdated
      retry={{ onClick: () => undefined }}
      scheme="light"
      width={390}
    >
      <i>frame</i>
    </CanvasFrame>,
  );
  assert.equal(
    screen.getByRole("status").textContent,
    "This preview was built with an older version of Mokly. Update Mokly in the project, then publish it again.",
  );
  assert.equal(screen.queryAllByRole("button").length, 0);
});

test("a live screen that did not start keeps its page clear, with a note and Try again at its bottom", () => {
  let tries = 0;
  const { container } = render(
    <CanvasFrame
      height={844}
      kind="mobile"
      label="Mobile · Light"
      liveFailed={{ onClick: () => (tries += 1) }}
      scheme="light"
      width={390}
    >
      <i>page</i>
    </CanvasFrame>,
  );
  const figure = container.querySelector("figure");
  assert.equal(figure?.dataset.dimmed, undefined);
  assert.equal(figure?.dataset.late, undefined);
  assert.equal(screen.getByText("page").tagName, "I");
  assert.equal(
    screen.getByRole("status").textContent,
    "This screen could not start. Try again",
  );
  assert.equal(
    container.querySelector(".mbk-canvas-frame-live")?.className,
    "mbk-canvas-frame-note mbk-canvas-frame-live mbk-reset",
  );
  screen.getByRole("button", { name: "Try again" }).click();
  assert.equal(tries, 1);
});

test("a static depiction of a live screen that did not start offers Try again as a link, with no other note", () => {
  const markup = renderToStaticMarkup(
    <CanvasFrame
      kind="mobile"
      label="Mobile · Light"
      liveFailed={{ href: "../overview/" }}
      scheme="light"
    >
      <i />
    </CanvasFrame>,
  );
  assert.equal(note(markup), undefined);
  assert.ok(
    markup.endsWith(
      '<div class="mbk-canvas-frame-note mbk-canvas-frame-live mbk-reset"><p class="mbk-frame-error mbk-reset" role="status">This screen could not start. <a class="mbk-empty-link mbk-reset" href="../overview/">Try again</a></p></div></div></figure>',
    ),
  );
});

/** A frame that holds `children`, with no failure. */
function standbyFrame(children: ReactNode) {
  return (
    <CanvasFrame
      height={844}
      kind="mobile"
      label="Mobile · Light"
      scheme="light"
      width={390}
    >
      {children}
    </CanvasFrame>
  );
}

const COVER =
  '<div aria-hidden="true" class="mbk-canvas-frame-cover mbk-reset">';

test("a standby is not the frame's document: a frame with only a standby is unavailable, and a cover lies over the standby under every shown document", () => {
  const alone = renderToStaticMarkup(
    standbyFrame(<PreviewIframe src="/next.html" standby />),
  );
  assert.equal(note(alone), UNAVAILABLE);
  assert.ok(alone.includes(`${COVER}</div><iframe aria-hidden="true"`));

  const shown = renderToStaticMarkup(
    standbyFrame([
      <PreviewIframe key={1} src="/home.html" title="Home" />,
      <PreviewIframe key={2} src="/next.html" standby />,
    ]),
  );
  assert.equal(note(shown), undefined);
  assert.ok(shown.includes(COVER));

  const none = renderToStaticMarkup(
    standbyFrame(<PreviewIframe src="/home.html" title="Home" />),
  );
  assert.equal(none.includes("mbk-canvas-frame-cover"), false);
});

test("the stylesheet puts a standby under the cover, and the cover under the page and its picture", () => {
  const css = (file: string) =>
    readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const zIndex = (sheet: string, selector: string) =>
    new RegExp(
      `\\n${selector.replace(".", "\\.")} \\{[^}]*z-index: (-?\\d+);`,
      "u",
    ).exec(sheet)?.[1];
  const preview = css("preview-frame/preview-frame.css");
  const canvas = css("canvas-frame/canvas-frame.css");
  assert.equal(zIndex(preview, ".mbk-frag-standby"), "-2");
  assert.equal(zIndex(canvas, ".mbk-canvas-frame-cover"), "-1");
  assert.equal(zIndex(preview, ".mbk-frag-picture"), "1");
});
