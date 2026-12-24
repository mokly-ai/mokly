/**
 * The Use case artboards of the Canvas viewer family: a use case as one
 * section of step frames, on Browse and on its Changes tab, and its stage
 * while the route's details load or after their load failed.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them. Each key starts with `useCase`, so no key of another
 * state kind replaces one.
 */
export const FLOW_PAGES = {
  useCase: "app/viewer/flows/tour",
  useCaseChanges: "app/viewer/flows/tour/changes",
  useCaseMobile: "app/viewer/flows/tour/mobile",
  useCaseDark: "app/viewer/flows/tour/dark",
  useCaseSecondStep: "app/viewer/flows/tour/second-step",
  useCaseLoading: "app/viewer/flows/tour/loading",
  useCaseFailed: "app/viewer/flows/tour/failed",
} as const;

export type FlowDestination = (typeof FLOW_PAGES)[keyof typeof FLOW_PAGES];
