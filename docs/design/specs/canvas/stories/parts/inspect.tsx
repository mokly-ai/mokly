import {
  VariantControls,
  type VariantField,
} from "../../parts/component_props.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import {
  InspectBody,
  InspectLayers,
  listedFrames,
} from "../../parts/inspect_layers.js";
import {
  InspectFrameSelected,
  type FrameSubject,
} from "../../parts/inspect_selection.js";
import { layerElement as el, type LayerNode } from "../../parts/layers.js";

import { MENU, MENU_STORIES } from "./branch.js";

/** The args of a Menu story, which its data args make into fields. */
interface MenuArgs {
  label: string;
  open: boolean;
  disabled?: boolean | undefined;
}

/** The failed Expanded story's args, as the stories file declares them. */
const EXPANDED_ARGS: MenuArgs = { label: "Options", open: true };

/**
 * The fields that Mokly derives from a Menu story's data args: a text field
 * for the label, a toggle for `open`, and an optional toggle for
 * `disabled`, which the Menu's argTypes declare.
 */
function menuFields(args: MenuArgs): readonly VariantField[] {
  return [
    {
      name: "label",
      label: "label",
      input: (id) => <input defaultValue={args.label} id={id} type="text" />,
    },
    {
      name: "open",
      label: "open",
      input: (id) => (
        <input defaultChecked={args.open} id={id} type="checkbox" />
      ),
    },
    {
      name: "disabled",
      label: "disabled",
      optional: true,
      unset: args.disabled === undefined,
      input: (id) => (
        <input
          defaultChecked={args.disabled ?? false}
          id={id}
          type="checkbox"
        />
      ),
    },
  ];
}

/**
 * The Layers tree of a frame that holds the error document, as Mokly writes
 * it in place of a story that could not render: its box, then the title,
 * the paragraph with the tag in code, the Reason label, and the reason. The
 * rows name the document's own classes, which the element layers report, and
 * the box stands closed, because it holds no component.
 */
const ERROR_LAYERS: readonly LayerNode[] = [
  el("div.mokly-story-error", [
    el("p.mokly-story-error-title"),
    el("p", [el("code")]),
    el("p.mokly-story-error-label"),
    el("code.mokly-story-error-reason"),
  ]),
];

/** The Menu, which each frame of its set shows in a story. */
const MENU_SUBJECT: FrameSubject = { ...MENU, kind: "component" };

/**
 * Inspect for the failed Expanded story, with its frame selected: the Layers
 * tree of the set's frames, open on the error document that the selected one
 * holds, and the selected frame on its Props tab, which edits the story's
 * args in place, as for any entry with controls, so a reader can try args
 * that render.
 */
export function FailedStoryInspect({
  frame,
  frames,
}: {
  frame: CanvasFrameSpec;
  /** The set's frames. */
  frames: readonly CanvasFrameSpec[];
}) {
  const story = MENU_STORIES.expanded;
  return (
    <InspectBody
      layers={
        <InspectLayers
          alone
          current={frame.id}
          frames={{ frames: listedFrames(frames) }}
          nodes={ERROR_LAYERS}
          selected
        />
      }
    >
      <InspectFrameSelected
        frame={frame}
        initial
        nodes={ERROR_LAYERS}
        props={
          <VariantControls
            fields={menuFields(EXPANDED_ARGS)}
            id={`menu-${story.slug}`}
            title={story.title}
          />
        }
        subject={MENU_SUBJECT}
        tab="props"
      />
    </InspectBody>
  );
}
