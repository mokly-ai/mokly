import type { ElementRef, FrameRef, StageSelection } from "@mokly/viewer";

import type { components } from "../../api/generated/schema";

import { contextCopy } from "./copy";

/**
 * The context of a message: what the stage showed when the reader sent it,
 * as `agent-sessions-context.md` gives it, and the words of its chip.
 */

export type MessageContext = components["schemas"]["AgentMessageContext"];
type ContextElement = components["schemas"]["ContextElement"];

/** A message as a send gives it: its text, and its context and files, if any. */
export interface SentMessage {
  body: string;
  context?: MessageContext | null | undefined;
  attachments?: readonly { attachmentId: string }[];
}

/** The frame under the centre of the stage, with its entry's title. */
export interface StagePlace {
  frame: FrameRef;
  screen: string | undefined;
}

const textBytes = 1_024;
const pathIndexes = 1_000;
const encoder = new TextEncoder();

/**
 * A text as the API takes it: no control characters and at most 1,024
 * UTF-8 bytes, cut at a character. The viewer cuts a layer's texts by
 * characters, so a long class name can need the cut.
 */
export function contextText(text: string): string {
  const clean = text.replace(/\p{Cc}/gu, " ");
  if (encoder.encode(clean).length <= textBytes) return clean;
  let cut = "";
  let bytes = 0;
  for (const char of clean) {
    bytes += encoder.encode(char).length;
    if (bytes > textBytes) break;
    cut += char;
  }
  return cut;
}

/** An optional text of an `ElementRef`, which is null when nothing is left. */
function nullableText(text: string | null): string | null {
  const kept = text === null ? "" : contextText(text);
  return kept === "" ? null : kept;
}

/** A required text, or its fallback when nothing is left of it. */
function requiredText(text: string | undefined, fallback: string): string {
  const kept = text === undefined ? "" : contextText(text);
  return kept === "" ? contextText(fallback) : kept;
}

/** The frame of an element: its own scope, which the API holds equal. */
function elementFrame(element: ElementRef): FrameRef {
  return {
    screenPath: element.screenPath,
    ...(element.stepIndex === undefined
      ? {}
      : { stepIndex: element.stepIndex }),
    viewport: element.viewport,
    colorScheme: element.colorScheme,
  };
}

function contextElement(element: ElementRef): ContextElement | undefined {
  const { path } = element;
  if (path.length === 0 || path.length > pathIndexes) return undefined;
  return {
    screenPath: contextText(element.screenPath),
    ...(element.stepIndex === undefined
      ? {}
      : { stepIndex: element.stepIndex }),
    viewport: element.viewport,
    colorScheme: element.colorScheme,
    owner: element.owner,
    path: [...path],
    tag: requiredText(element.tag, "element"),
    id: nullableText(element.id),
    className: nullableText(element.className),
    text: element.text,
  };
}

/**
 * The context of the stage on a branch: the selection's frame and part when
 * the reader selected one, else the frame under the stage's centre. A
 * selected frame alone gives no selection. A stage with no frame gives none.
 */
export function stageContext(
  branch: string,
  place: StagePlace | undefined,
  selection: StageSelection | null,
): MessageContext | undefined {
  const element = selection?.element && contextElement(selection.element);
  const frame = selection?.element
    ? elementFrame(selection.element)
    : (selection?.frame ?? place?.frame);
  if (frame === undefined) return undefined;
  const names = selection?.names;
  const component = names?.component && {
    path: requiredText(names.component.path, names.component.path),
    title: requiredText(names.component.title, names.component.path),
  };
  const part =
    element !== undefined
      ? { kind: "element" as const, element, component: component ?? null }
      : selection?.element === undefined &&
          selection?.key !== undefined &&
          component
        ? { kind: "instance" as const, key: selection.key, component }
        : null;
  const screen = selection ? names?.screen : place?.screen;
  return {
    branch,
    frame: { ...frame, screenPath: contextText(frame.screenPath) },
    screenTitle: requiredText(screen, frame.screenPath),
    selection: part,
  };
}

/** A context as a body gives it: as `context`, or no field at all. */
export function withContext(context: MessageContext | null | undefined): {
  context?: MessageContext;
} {
  return context ? { context } : {};
}

/** The files of a message as a body gives them, or no field without a file. */
export function withAttachments(ids: readonly string[]): {
  attachments?: string[];
} {
  return ids.length > 0 ? { attachments: [...ids] } : {};
}

/** The element's label, as the canvas names it, such as `button.hero-action`. */
function elementLabel(element: ContextElement): string {
  const first = element.className?.trim().split(/\s+/)[0];
  return first ? `${element.tag}.${first}` : element.tag;
}

/** What the chip of a context names, with its glyph and its place. */
export interface ContextChipFacts {
  glyph: "element" | "instance" | "screen";
  name: string;
  place: string;
}

/** The chip of a context: its most specific part, with its place. */
export function contextChip(context: MessageContext): ContextChipFacts {
  const { selection, screenTitle, frame } = context;
  if (selection?.kind === "element")
    return {
      glyph: "element",
      name: elementLabel(selection.element),
      place: contextCopy.in(screenTitle),
    };
  if (selection?.kind === "instance")
    return {
      glyph: "instance",
      name: selection.component.title,
      place: contextCopy.in(screenTitle),
    };
  return {
    glyph: "screen",
    name: screenTitle,
    place: contextCopy.frame(
      contextCopy.frames[frame.viewport ?? "reading"],
      contextCopy.schemes[frame.colorScheme],
    ),
  };
}

/**
 * What Remove holds against: the entry and the selection. A new selection,
 * or a frame of another entry, gives another subject.
 */
export function contextSubject(context: MessageContext): string {
  return JSON.stringify([context.frame.screenPath, context.selection]);
}
