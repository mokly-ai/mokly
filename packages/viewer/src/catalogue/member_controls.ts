/** The prop schema, controls and control order that one family member uses. */

import type { EntryDetail } from "@mokly/model";

/** The editable fields of one visual entry, beside its saved props. */
type MemberControls = Required<
  Pick<EntryDetail, "propSchema" | "controls" | "controlOrder">
>;

/**
 * The family's prop schema and control order, and the member's own controls
 * when it holds them, else the family's controls. `family` is the head of a
 * family file, or a decoded member that holds a copy of the head. Only a
 * current component variant holds controls of its own. `undefined` when the
 * family holds no schema, controls or control order, as for a page.
 */
export function memberControls(
  family: Partial<MemberControls> | undefined,
  own?: EntryDetail["controls"],
): MemberControls | undefined {
  const { propSchema, controls, controlOrder } = family ?? {};
  return propSchema && controls && controlOrder
    ? { propSchema, controls: own ?? controls, controlOrder }
    : undefined;
}
