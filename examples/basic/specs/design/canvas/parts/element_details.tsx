/**
 * Why a frame's element details are not ready: they load until the frame's
 * runtime check passes, or the frame gives none, as after a failed check, a
 * missing or broken map, or on a mount without element methods.
 */
export type ElementDetailsStatus = "loading" | "unavailable";

/** The line that says why a frame shows no element details, by status. */
export const ELEMENT_DETAILS_LINES = {
  loading: "Loading element details…",
  unavailable: "Element details aren’t available for this frame.",
} as const satisfies Record<ElementDetailsStatus, string>;

/**
 * The note in the Selection section while the frame's element details are
 * not ready: directly below the section's head in every state, so below the
 * selected instance's head, or above the hint with nothing selected. A plain
 * note, because the Layers head above it already announces the loading.
 */
export function ElementDetailsNote({
  status,
}: {
  status: ElementDetailsStatus;
}) {
  return <p className="cv-hint cv-el-note">{ELEMENT_DETAILS_LINES[status]}</p>;
}
