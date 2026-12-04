import type { Owner } from "../app-regions";

/**
 * The people in the bar's end slot and the menus that they open. The bar is
 * each page's whole subject, as it is for the account menu. No application
 * source draws presence yet, so each page names the viewer route's presence
 * slot, whose arrival declares the files that answer for it.
 */
const presenceSlot: Owner = {
  region: "bar",
  pending: "screens/viewer/presence.tsx",
};

export const viewerPresenceOwners = {
  "product/viewer/standalone/presence": presenceSlot,
  "product/viewer/standalone/presence/many": presenceSlot,
  "product/viewer/standalone/presence/following": presenceSlot,
  "product/viewer/standalone/presence/reconnecting": presenceSlot,
  "product/viewer/standalone/person-menu": presenceSlot,
  "product/viewer/standalone/person-menu/people": presenceSlot,
} as const satisfies Record<string, Owner>;
