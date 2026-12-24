/** Screen copy for stylesheet evidence, as the CSS evidence contract fixes it. */
export const SCREEN_STYLE_COPY = {
  files: "Changes to these files may affect this screen:",
  matched: "Changed styles that apply to this screen:",
  outside:
    "These changed styles also apply outside the changed components on this screen:",
  unresolved:
    "This change can apply anywhere on the screen, so the screen stays in Changes:",
  unnamed:
    "This change can apply anywhere on the screen, so the screen stays in Changes.",
  excluded:
    "This stylesheet changed, but none of the changed styles apply to this screen.",
  /**
   * The outcome label of a changed view that only its stylesheets prove, as
   * each compared frame of `app/viewer/evidence/styles` reads it.
   */
  stylesChanged: "Styles this screen uses changed",
  /**
   * The outcome label of an unchanged view that changed components affect,
   * as each compared frame of `app/viewer/components/affected` reads it.
   */
  componentsChanged: "Components this screen uses changed",
  /** Details of a screen that only changed components affect end with it. */
  sharedImpact: "Changed components that this screen uses affect its preview.",
} as const;

/**
 * The same evidence for a whole-document page. Mokly records no component
 * output on a page, so every match on it is outside the changed components,
 * and changed components never give it a sentence of their own.
 */
export const PAGE_STYLE_COPY = {
  files: "Changes to these files may affect this page:",
  matched: "Changed styles that apply to this page:",
  outside:
    "These changed styles also apply outside the changed components on this page:",
  unresolved:
    "This change can apply anywhere on the page, so the page stays in Changes:",
} as const;
