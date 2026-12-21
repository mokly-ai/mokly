/**
 * The Props and controls artboards of the Canvas viewer family: the edit
 * states of Inspect's Props section, and a static build's chosen variants
 * on Browse. `../../parts/destinations.ts` spreads them into
 * `CANVAS_PAGES`, so Canvas links reach them.
 */
export const PROPS_PAGES = {
  propsEditing: "app/viewer/props/editing",
  propsEdited: "app/viewer/props/editing/edited",
  propsUnset: "app/viewer/props/editing/unset",
  propsReset: "app/viewer/props/editing/reset",
  propsPending: "app/viewer/props/states",
  propsInvalid: "app/viewer/props/states/invalid",
  propsInvalidTogether: "app/viewer/props/states/invalid-together",
  propsError: "app/viewer/props/states/error",
  propsLaterEdit: "app/viewer/props/states/later-edit",
  propsLaterPending: "app/viewer/props/states/later-pending",
  propsExpired: "app/viewer/props/states/expired",
  propsPreparing: "app/viewer/props/preparing",
  propsPreparingFailed: "app/viewer/props/preparing/failed",
  propsPublished: "app/viewer/props/read-only",
  propsPublishedDisabled: "app/viewer/props/read-only/disabled",
  propsPublishedBrowse: "app/viewer/props/read-only/browse",
  propsPublishedDisabledBrowse: "app/viewer/props/read-only/disabled-browse",
  propsNoProps: "app/viewer/props/read-only/no-props",
  propsLoading: "app/viewer/props/loading",
  propsLoadingFailed: "app/viewer/props/loading/failed",
} as const;

export type PropsDestination = (typeof PROPS_PAGES)[keyof typeof PROPS_PAGES];
