/** Catalogue paths and application routes the site mockups link between. */

import { openSource } from "../../../../fixtures/site";

/** Owning site screens, addressed by catalogue path. */
export const SITE_SCREENS = {
  changelog: "marketing-site/changelog",
  complaints: "marketing-site/complaints",
  docs: "marketing-site/docs",
  download: "marketing-site/download",
  gallery: "marketing-site/gallery",
  home: "marketing-site/home",
  pricing: "marketing-site/pricing",
  privacy: "marketing-site/privacy",
  security: "marketing-site/security",
  terms: "marketing-site/terms",
} as const;

/** One of the ten site screens in the design catalogue. */
export type SiteScreen = (typeof SITE_SCREENS)[keyof typeof SITE_SCREENS];

/** The site screens that the header and the menu list, in reading order. */
export const SITE_NAV_SCREENS: ReadonlyArray<readonly [SiteScreen, string]> = [
  [SITE_SCREENS.docs, "Docs"],
  [SITE_SCREENS.gallery, "Gallery"],
  [SITE_SCREENS.pricing, "Pricing"],
];

/** The footer's Product group, in reading order. */
export const SITE_PRODUCT_SCREENS: ReadonlyArray<
  readonly [SiteScreen, string]
> = [
  [SITE_SCREENS.home, "Home"],
  [SITE_SCREENS.docs, "Docs"],
  [SITE_SCREENS.changelog, "Changelog"],
  [SITE_SCREENS.gallery, "Gallery"],
  [SITE_SCREENS.pricing, "Pricing"],
];

/** Legal screens in the reading order used by the footer and policy pages. */
export const SITE_LEGAL_SCREENS: ReadonlyArray<readonly [SiteScreen, string]> =
  [
    [SITE_SCREENS.terms, "Terms"],
    [SITE_SCREENS.privacy, "Privacy"],
    [SITE_SCREENS.complaints, "Complaints"],
    [SITE_SCREENS.security, "Security"],
  ];

/**
 * The page name of each screen, which the header's file title and the
 * footer's status bar show after `mokly.ai —`.
 */
export const SITE_PAGE_NAMES: Readonly<Record<SiteScreen, string>> = {
  [SITE_SCREENS.changelog]: "Changelog",
  [SITE_SCREENS.complaints]: "Complaints",
  [SITE_SCREENS.docs]: "Docs",
  [SITE_SCREENS.download]: "Download",
  [SITE_SCREENS.gallery]: "Gallery",
  [SITE_SCREENS.home]: "Home",
  [SITE_SCREENS.pricing]: "Pricing",
  [SITE_SCREENS.privacy]: "Privacy",
  [SITE_SCREENS.security]: "Security",
  [SITE_SCREENS.terms]: "Terms",
};

/**
 * Where the main Get started, Create an account and Start a 7-day trial go:
 * the application's `/sign-up`, which the sign-up screen of the product
 * mockups owns.
 */
export const SIGN_UP_SCREEN = "app/account/sign-up";

/** Where Get started goes in the header, the menu and the home hero. */
export const GET_STARTED_SCREEN = SIGN_UP_SCREEN;

/**
 * Where a project of the gallery goes: the application's
 * `/{workspace}/{project}`, which the viewer's ready drawing of a public
 * project for a reader who is not signed in owns.
 */
export const PUBLIC_PROJECT_SCREEN = "app/viewer/branch/signed-out";

/** Public destinations outside the site and application origins. */
export const EXTERNAL_LINKS = openSource;

/** Mark a header or footer link when it addresses the rendered screen. */
export function currentPage(
  active: SiteScreen,
  screen: SiteScreen,
): "page" | undefined {
  return active === screen ? "page" : undefined;
}
