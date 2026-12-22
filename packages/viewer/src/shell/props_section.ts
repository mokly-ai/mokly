/**
 * Whether Inspect shows its Props section, under the Props section rules of
 * `docs/protocol/mokly-component-inspector-sections.md`. The design mockups
 * read this switch too.
 */
export const PROPS_SECTION_SHOWN: boolean = false;

declare global {
  /** Shows the Props section on this page while the switch is off. */
  var moklyPropsSection: boolean | undefined;
}

/**
 * Whether this page shows the Props section. The section's tests turn it on
 * for their own page, so its form and its states stay tested while the
 * product leaves the section out.
 */
export function propsSectionShown(): boolean {
  return globalThis.moklyPropsSection ?? PROPS_SECTION_SHOWN;
}
