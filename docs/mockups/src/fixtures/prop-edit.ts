import { viewSandboxCopy } from "./view-sandbox";
import type { SampleChange } from "./viewer-catalogue";

/**
 * A prop edit on the stored screens of the branch that Cal reads: the hero
 * of Home that he selected on the canvas, its props, and the words of the
 * Props tab around them. The words are those that `@mokly/viewer` writes in
 * `component_controls_copy.ts`, because the package draws the Props tab in
 * the app as well. Mockup-only; never import it into the app.
 */
export const propEditCopy = {
  heading: "Edit props",
  readonlyHeading: "Saved props",
  /** The status of an edit whose render waits, here for the live screens. */
  updating: "Updating preview…",
  failed: "Editing could not start.",
  retry: "Try again",
  edited: "1 prop edited",
  set: (name: string) => "Set " + name,
  setAction: "Set",
  notSet: "Not set",
  undo: (name: string) => "Undo " + name,
  /** The empty choice of a select. */
  chooseValue: "Choose a value",
  /** Why the props are read-only while the workspace has no minutes. */
  noMinutes: viewSandboxCopy.minutes.title,
} as const;

/** One prop of the hero: its label, its saved value and its control. */
export interface HeroProp {
  name: string;
  label: string;
  saved: string;
  control: { kind: "text" } | { kind: "select"; options: readonly string[] };
}

/** The selected component: the hero of Home, an instance of Hero. */
export const heroInstance = {
  component: "Hero",
  instanceId: "hero",
  props: [
    { name: "title", label: "Title", saved: "Home", control: { kind: "text" } },
    {
      name: "action",
      label: "Action",
      saved: "Get started",
      control: { kind: "text" },
    },
    {
      name: "tone",
      label: "Tone",
      saved: "Neutral",
      control: { kind: "select", options: ["Neutral", "Accent"] },
    },
  ] satisfies readonly HeroProp[],
} as const;

/** Cal's edit: the hero's tone, from Neutral to Accent. */
export const heroEdit = { name: "tone", value: "Accent" } as const;

/** The value of one of the hero's props once Cal's edit applies. */
function editedValue(name: string): string | undefined {
  return name === heroEdit.name
    ? heroEdit.value
    : heroInstance.props.find((prop) => prop.name === name)?.saved;
}

/**
 * What the live screens draw of the hero once Cal's edit renders: the tone
 * of the edited props, and the action's width unchanged, because the edit
 * sets no prop of its width.
 */
export const heroEditChange: SampleChange = {
  tone: editedValue("tone") === "Accent" ? "accent" : "neutral",
  wide: false,
};
