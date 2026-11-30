import { CANVAS_PAGES } from "../canvas/parts/destinations.js";
import type { CatalogueNavigationProps } from "../library/chrome/catalogue-navigation.js";

type NavigationRows = CatalogueNavigationProps["rows"];

/** Whether the Profile folder is open. */
export type ProfileList = "closed" | "open";

/**
 * The Profile screen is its folder's own page, so the Profile folder stays a
 * folder row and the screen is its first child. The screen's row has the
 * folder's name and discloses only its Unverified email variant. The
 * folder's other members, Notifications and Security, follow it. Profile
 * opens its Canvas artboard. No artboard depicts the members or the variant,
 * so those rows stay depictions.
 */
function profileRows(folder: ProfileList): NavigationRows {
  return [
    {
      key: "account-profile",
      depth: 1,
      kind: "folder",
      label: "Profile",
      open: folder === "open",
    },
    {
      key: "profile",
      index: true,
      depth: 2,
      kind: "screen",
      label: "Profile",
      to: CANVAS_PAGES.unchanged,
      variants: "closed",
    },
    {
      key: "profile-unverified",
      depth: 3,
      kind: "variant",
      label: "Unverified email",
      variantParentKind: "screen",
    },
    {
      key: "profile-notifications",
      depth: 2,
      kind: "screen",
      label: "Notifications",
    },
    {
      key: "profile-security",
      depth: 2,
      kind: "screen",
      label: "Security",
    },
  ];
}

/**
 * The Account area of the depicted catalogue. `Account` takes its title from
 * its slug; `Billing & Payments` takes its title from its folder record,
 * because its slug, `billing`, cannot spell it. Billing holds the Invoice screen
 * with its Overdue variant and the Payment terms document. No artboard depicts
 * Invoice from All, so its row stays a depiction. Billing and Profile are
 * both folder rows, so they sort by title.
 */
export function accountBranch(profile: ProfileList): NavigationRows {
  return [
    {
      key: "account",
      depth: 0,
      kind: "folder",
      label: "Account",
      open: true,
    },
    {
      key: "billing",
      depth: 1,
      kind: "folder",
      label: "Billing & Payments",
      open: true,
    },
    {
      key: "invoice",
      depth: 2,
      kind: "screen",
      label: "Invoice",
      variants: "closed",
    },
    {
      key: "invoice-overdue",
      depth: 3,
      kind: "variant",
      label: "Overdue",
      variantParentKind: "screen",
    },
    {
      key: "payment-terms",
      depth: 2,
      kind: "document",
      label: "Payment terms",
      to: CANVAS_PAGES.document,
    },
    ...profileRows(profile),
  ];
}

/**
 * Changes on a branch where only Security changed. Profile is unmodified, so
 * Changes keeps the Profile folder only as the ancestry of Security. No
 * artboard depicts the changed member, so its row is a picture.
 */
export const PROFILE_CHANGES_ROWS: NavigationRows = [
  {
    key: "account",
    depth: 0,
    kind: "folder",
    label: "Account",
    open: true,
  },
  {
    key: "account-profile",
    depth: 1,
    kind: "folder",
    label: "Profile",
    open: true,
  },
  {
    key: "profile-security",
    changed: true,
    depth: 2,
    kind: "screen",
    label: "Security",
  },
];

/**
 * This branch moved `billing` under `account`. Changes keeps one row per
 * moved entry at its new place, labelled Moved: Invoice moved with edits, and
 * its Overdue variant and the Payment terms document moved unchanged.
 */
export const MOVED_ROWS: NavigationRows = [
  {
    key: "account",
    depth: 0,
    kind: "folder",
    label: "Account",
    open: true,
  },
  {
    key: "billing",
    depth: 1,
    kind: "folder",
    label: "Billing & Payments",
    open: true,
  },
  {
    key: "invoice",
    depth: 2,
    kind: "screen",
    label: "Invoice",
    moved: true,
    to: CANVAS_PAGES.moved,
    variants: "open",
  },
  {
    key: "invoice-overdue",
    depth: 3,
    kind: "variant",
    label: "Overdue",
    moved: true,
    variantParentKind: "screen",
  },
  {
    key: "payment-terms",
    depth: 2,
    kind: "document",
    label: "Payment terms",
    moved: true,
  },
];

/** Every moved entry counts once in Changes. */
export const MOVED_COUNT = MOVED_ROWS.filter((row) => row.moved).length;
