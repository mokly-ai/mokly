import type { Owner } from "../app-regions";

/**
 * The people in the bar's end slot and the menus that they open. The bar is
 * each page's whole subject, as it is for the account menu, and the slot
 * bar's sources draw every control on it. A person's control shows only data:
 * a name, initials or a count, which the comparison reads through the
 * presence fixture's values. Its words are its accessible name, which the
 * comparison does not read, so `presence-stack.tsx` answers for no label.
 */
const slotBar = [
  "viewer/chrome.tsx",
  "screens/viewer/slots.tsx",
  "screens/viewer/more-menu.tsx",
];

const presenceBar: Owner = { region: "bar", files: slotBar };

/** Whom the reader follows: the chip's Stop and the compact Following. */
const followingBar: Owner = {
  region: "bar",
  files: [...slotBar, "viewer/presence-follow.tsx"],
};

export const viewerPresenceOwners = {
  "product/viewer/standalone/presence": presenceBar,
  "product/viewer/standalone/presence/many": presenceBar,
  "product/viewer/standalone/presence/following": followingBar,
  "product/viewer/standalone/presence/reconnecting": presenceBar,
  "product/viewer/standalone/person-menu": presenceBar,
  "product/viewer/standalone/person-menu/people": presenceBar,
  "product/viewer/standalone/person-menu/from-list": presenceBar,
} as const satisfies Record<string, Owner>;
