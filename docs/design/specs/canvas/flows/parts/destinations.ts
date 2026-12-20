/**
 * The Use case artboards of the Canvas viewer family: a use case as one
 * section of step frames, on Browse and on its Changes tab, and its stage
 * while the route's details load or after their load failed.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them. Each key starts with `useCase`, so no key of another
 * state kind replaces one.
 */
export const FLOW_PAGES = {
  useCase: "viewer-design/canvas/flows/tour",
  useCaseChanges: "viewer-design/canvas/flows/tour/changes",
  useCaseMobile: "viewer-design/canvas/flows/tour/mobile",
  useCaseDark: "viewer-design/canvas/flows/tour/dark",
  useCaseSecondStep: "viewer-design/canvas/flows/tour/second-step",
  useCaseLoading: "viewer-design/canvas/flows/tour/loading",
  useCaseFailed: "viewer-design/canvas/flows/tour/failed",
} as const;

export type FlowDestination = (typeof FLOW_PAGES)[keyof typeof FLOW_PAGES];
