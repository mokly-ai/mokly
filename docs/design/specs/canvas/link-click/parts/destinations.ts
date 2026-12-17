/**
 * The After a link click artboards of the Canvas viewer family, with those
 * of its A detail fails folder.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them. Each key starts with `linkClick`, so no key of another
 * state kind replaces one.
 */
export const LINK_CLICK_PAGES = {
  linkClickToday: "design/canvas/link-click/today",
  linkClickScreen: "design/canvas/link-click/screen",
  linkClickScreenPainted: "design/canvas/link-click/screen/painted",
  linkClickScreenInspect: "design/canvas/link-click/screen/inspect",
  linkClickDocument: "design/canvas/link-click/document",
  linkClickDocumentPainted: "design/canvas/link-click/document/painted",
  linkClickFailedKeep: "design/canvas/link-click/failed/keep",
  linkClickFailedKeepInspect: "design/canvas/link-click/failed/keep/inspect",
  linkClickFailedReplace: "design/canvas/link-click/failed/replace",
  linkClickFailedLine: "design/canvas/link-click/failed/line",
} as const;

export type LinkClickDestination =
  (typeof LINK_CLICK_PAGES)[keyof typeof LINK_CLICK_PAGES];

/**
 * The use cases of the folder and of its `failed/` folder, which the steps
 * of each flow list in their `useCasePaths`, by complete path.
 */
export const LINK_CLICK_FLOWS = {
  today: "design/canvas/link-click/today-flow",
  frames: "design/canvas/link-click/frames-flow",
  keep: "design/canvas/link-click/failed/keep-flow",
  replace: "design/canvas/link-click/failed/replace-flow",
  line: "design/canvas/link-click/failed/line-flow",
} as const;
