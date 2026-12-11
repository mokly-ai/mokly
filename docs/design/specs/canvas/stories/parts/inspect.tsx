import { UsageList } from "../../../../../../packages/ui/src/usage-list/usage-list.js";
import {
  VariantControls,
  type VariantField,
} from "../../parts/component_props.js";
import type { CanvasFrameSpec } from "../../parts/frames.js";
import { InspectFold } from "../../parts/inspect.js";
import { InspectBody, InspectLayers } from "../../parts/inspect_layers.js";
import { InspectFrameSelected } from "../../parts/inspect_selection.js";
import { layerElement as el, type LayerNode } from "../../parts/layers.js";

import { MENU_STORIES } from "./branch.js";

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

/**
 * Inspect for the failed Expanded story, with its frame selected: the Layers
 * tree of the error document that the frame holds, which renders no
 * registered component, so the tree's head says so above the element rows;
 * then the selected frame; then Props, unfolded, which edits the story's
 * args in place, as for any entry with controls, so a reader can try args
 * that render, and which the details open scrolled to; and Usage, which
 * lists no consumers, because no screen uses the Menu.
 */
export function FailedStoryInspect({ frame }: { frame: CanvasFrameSpec }) {
  const story = MENU_STORIES.expanded;
  const fields = menuFields(EXPANDED_ARGS);
  return (
    <InspectBody
      layers={<InspectLayers frames={[frame]} nodes={ERROR_LAYERS} />}
    >
      <InspectFrameSelected frame={frame} variant={story.title} />
      <InspectFold
        count={fields.length}
        initial
        name="props"
        open
        title="Props"
      >
        <VariantControls
          fields={fields}
          id={`menu-${story.slug}`}
          title={story.title}
        />
      </InspectFold>
      <InspectFold count={0} name="usage" title="Usage">
        <UsageList affected={[]} usedBy={[]} />
      </InspectFold>
    </InspectBody>
  );
}
