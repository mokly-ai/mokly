import type { ReactNode } from "react";

import {
  actionFields,
  editedFields,
  VariantControls,
  type ActionValues,
  type VariantEdit,
  type VariantField,
} from "./component_props.js";
import { CANVAS_PAGES } from "./destinations.js";

/** The props that Welcome's source gives its own Action. */
export const DETAILS_SAVED: ActionValues = {
  label: "View details",
  tone: "primary",
};

/** The props that Welcome's source gives its Toolbar. */
export const TOOLBAR_SAVED = { title: "Workspace actions" };

/**
 * The edit form of Welcome's own Action, in place on the page: the Action's
 * controls holding the given values, and its destination, which no control
 * edits.
 */
export function DetailsControls({
  edit,
  values = DETAILS_SAVED,
}: {
  edit?: VariantEdit | undefined;
  values?: ActionValues | undefined;
}): ReactNode {
  return (
    <VariantControls
      edit={edit}
      fields={editedFields(
        actionFields(values),
        values,
        DETAILS_SAVED,
        CANVAS_PAGES.selectionProps,
      )}
      id="instance-details"
      readOnly={[{ name: "destination", value: '"details"' }]}
      title="details"
    />
  );
}

/** The Toolbar's one control, holding the given title. */
function toolbarFields(title: string): readonly VariantField[] {
  return [
    {
      name: "title",
      label: "Title",
      input: (id) => (
        <input defaultValue={title} id={id} maxLength={80} type="text" />
      ),
    },
  ];
}

/**
 * The edit form of Welcome's Toolbar, in place on the page: its title, and
 * the slot that Welcome fills.
 */
export function ToolbarControls({
  title = TOOLBAR_SAVED.title,
}: {
  title?: string | undefined;
}): ReactNode {
  return (
    <VariantControls
      fields={editedFields(
        toolbarFields(title),
        { title },
        TOOLBAR_SAVED,
        CANVAS_PAGES.instanceEdited,
      )}
      id="instance-toolbar"
      readOnly={[{ name: "Slots", value: "children · Supplied by this page" }]}
      title="toolbar"
    />
  );
}
