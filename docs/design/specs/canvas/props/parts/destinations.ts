/**
 * The Props and controls artboards of the Canvas viewer family: the edit
 * states of Inspect's Props section, and a static build's chosen variants
 * on Browse. `../../parts/destinations.ts` spreads them into
 * `CANVAS_PAGES`, so Canvas links reach them.
 */
export const PROPS_PAGES = {
  propsEditing: "viewer-design/canvas/props/editing",
  propsEdited: "viewer-design/canvas/props/editing/edited",
  propsUnset: "viewer-design/canvas/props/editing/unset",
  propsReset: "viewer-design/canvas/props/editing/reset",
  propsPending: "viewer-design/canvas/props/states",
  propsInvalid: "viewer-design/canvas/props/states/invalid",
  propsInvalidTogether: "viewer-design/canvas/props/states/invalid-together",
  propsError: "viewer-design/canvas/props/states/error",
  propsLaterEdit: "viewer-design/canvas/props/states/later-edit",
  propsLaterPending: "viewer-design/canvas/props/states/later-pending",
  propsExpired: "viewer-design/canvas/props/states/expired",
  propsPreparing: "viewer-design/canvas/props/preparing",
  propsPreparingFailed: "viewer-design/canvas/props/preparing/failed",
  propsPublished: "viewer-design/canvas/props/read-only",
  propsPublishedDisabled: "viewer-design/canvas/props/read-only/disabled",
  propsPublishedBrowse: "viewer-design/canvas/props/read-only/browse",
  propsPublishedDisabledBrowse:
    "viewer-design/canvas/props/read-only/disabled-browse",
  propsNoProps: "viewer-design/canvas/props/read-only/no-props",
  propsLoading: "viewer-design/canvas/props/loading",
  propsLoadingFailed: "viewer-design/canvas/props/loading/failed",
} as const;

export type PropsDestination = (typeof PROPS_PAGES)[keyof typeof PROPS_PAGES];
