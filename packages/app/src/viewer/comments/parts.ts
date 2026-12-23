import type { MarkerState } from "@mokly/viewer";

import type { Thread, ThreadAnchor } from "../../data/comments";
import { personColor, personColors } from "../../presence/colors";
import { readerInitials } from "../account-trigger";

import { commentCopy } from "./copy";

/** What a thread is on: the whole screen, an instance or an element. */
export type ThreadPart = ThreadAnchor["part"];

/** The words of the common tags; any other element is an Element. */
const tagWords: Readonly<Record<string, string>> = {
  a: "Link",
  button: "Button",
  form: "Form",
  footer: "Footer",
  header: "Header",
  h1: "Heading",
  h2: "Heading",
  h3: "Heading",
  h4: "Heading",
  h5: "Heading",
  h6: "Heading",
  img: "Image",
  input: "Field",
  label: "Label",
  li: "List item",
  nav: "Navigation",
  ol: "List",
  p: "Paragraph",
  section: "Section",
  select: "Field",
  svg: "Picture",
  table: "Table",
  textarea: "Field",
  ul: "List",
};

/**
 * What a thread is on, as its row, its heading and its pin name it: an
 * instance as `{title} · {instanceId}`, as the rows of Layers name it, an
 * element by a word for its tag, and the screen as Whole screen.
 */
export function partName(part: ThreadPart): string {
  if (part.kind === "screen") return commentCopy.wholeScreen;
  if (part.kind === "instance") return part.title + " · " + part.instanceId;
  return tagWords[part.tag.toLowerCase()] ?? "Element";
}

const viewWords = {
  mobile: "Mobile",
  desktop: "Desktop",
  light: "Light",
  dark: "Dark",
} as const;

/** The view where a part's thread started, such as Mobile · Light. */
export function viewName(anchor: ThreadAnchor): string | undefined {
  if (anchor.part.kind === "screen") return undefined;
  return viewWords[anchor.viewport] + " · " + viewWords[anchor.colorScheme];
}

/** A person as the comments draw them: their name, initials and colour. */
export interface CommentPerson {
  name: string;
  /** Nothing for an account that is gone, whose pin has no initials. */
  initials: string | undefined;
  color: string | undefined;
}

/**
 * A person by their user ID and the name that the API gives, with the
 * initials and the colour of the presence helpers. An account that is gone
 * has neither.
 */
export function commentPerson(
  id: string | null,
  name: string | null,
): CommentPerson {
  if (id === null || name === null)
    return { name: name ?? "", initials: undefined, color: undefined };
  return {
    name,
    initials: readerInitials(name),
    color: personColors[personColor(id)],
  };
}

/**
 * Where the shown publication has a thread's part, from its marker's state:
 * `exact` or `guess` where the viewer places it, `away` where it reports the
 * part as absent, `expired` for an absent part whose origin publication
 * expired, `hidden` where the stage does not show its view, and `unknown`
 * where the viewer cannot tell, which gives no words. A thread on the screen
 * is `exact`.
 */
export type ThreadPlace =
  "exact" | "guess" | "away" | "expired" | "hidden" | "unknown";

export function threadPlace(
  thread: Thread,
  state: MarkerState | undefined,
): ThreadPlace {
  if (thread.anchor.part.kind === "screen") return "exact";
  if (state === undefined) return "unknown";
  if (state.status !== "unavailable")
    return state.match === "guess" ? "guess" : "exact";
  if (state.cause === "absent")
    return thread.originExpired ? "expired" : "away";
  return state.cause === "other-view" ? "hidden" : "unknown";
}

/** Whether a place leaves the part out of the shown publication. */
export function partAway(place: ThreadPlace): boolean {
  return place === "away" || place === "expired";
}

/**
 * A pin's name: the thread's author and what it is on, and, for a guessed
 * place, that the part may have moved. A thread that names no author gives
 * only the part.
 */
export function pinName(thread: Thread, place: ThreadPlace): string {
  const words = [partName(thread.anchor.part)];
  if (thread.authorName !== null) words.unshift(thread.authorName);
  if (place === "guess") words.push(commentCopy.guess.toLowerCase());
  return words.join(", ");
}
