import { currentScreen } from "./viewer-catalogue";

/**
 * The context of a message in the Agent tab: what Cal looked at when he
 * wrote it. The chip names its most specific part, with its place.
 */

/** What a context chip names: an element, a component's instance, or a screen alone. */
export type ContextKind = "element" | "instance" | "screen";

/** One context, with the words of its chip in each look. */
export interface MessageContext {
  kind: ContextKind;
  /** What the chip names. */
  name: string;
  /** The pill's place, after the name. */
  pillPlace: string;
  /** The attachment face's place, under the name. */
  facePlace: string;
}

const screen = currentScreen.title;

/** The contexts that the drawings show, on the Desktop · Light frame of Home. */
export const contexts = {
  element: {
    kind: "element",
    name: "button.hero-action",
    pillPlace: "in " + screen,
    facePlace: screen + " · Desktop",
  },
  instance: {
    kind: "instance",
    name: "Hero",
    pillPlace: "in " + screen,
    facePlace: screen + " · Desktop",
  },
  screen: {
    kind: "screen",
    name: screen,
    pillPlace: "Desktop · Light",
    facePlace: "Desktop · Light",
  },
} as const satisfies Record<ContextKind, MessageContext>;

/** The name of a drawn context. */
export type ContextName = keyof typeof contexts;

/** The words of the chip. */
export const contextCopy = {
  remove: (name: string) => "Remove " + name,
} as const;

/** Cal's message about the selected part. */
export const contextPrompt = "Round the corners of this a little more";
