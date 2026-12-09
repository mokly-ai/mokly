import type { ReactNode } from "react";

import { site } from "../../../fixtures/site";
import { Icon } from "../icons";

/**
 * One menu row: its glyph, its label, and where it leads: the catalogue
 * entry its action opens, or the page of the public site that it links.
 */
export type DrawnRow = { id: string; label: string; glyph: ReactNode } & (
  { to: string; href?: undefined } | { href: string; to?: undefined }
);

/** Settings, the first item of every reader's account menu. */
const settings: DrawnRow = {
  id: "settings",
  label: "Settings",
  glyph: <Icon name="settings" />,
  to: "product/settings/sections",
};

/**
 * Operator, which only an operator's menu holds, beneath Settings: it opens
 * the operator section on its overview.
 */
const operator: DrawnRow = {
  id: "operator",
  label: "Operator",
  glyph: <Icon name="access" />,
  to: "product/operator/overview",
};

/**
 * The items after Settings. Docs and Changelog open the site, so each carries
 * the external glyph in place of a glyph of its own.
 */
const rest: readonly DrawnRow[] = [
  {
    id: "docs",
    label: "Docs",
    glyph: <Icon name="external" />,
    href: site.docs,
  },
  {
    id: "changelog",
    label: "Changelog",
    glyph: <Icon name="external" />,
    href: site.changelog,
  },
  {
    id: "sign-out",
    label: "Sign out",
    glyph: <Icon name="signOut" />,
    to: "product/account/sign-in",
  },
];

/**
 * The account menu's items: Settings first, then Operator for an operator,
 * then Docs, Changelog and Sign out.
 */
export function accountItems(isOperator: boolean): readonly DrawnRow[] {
  return [settings, ...(isOperator ? [operator] : []), ...rest];
}
