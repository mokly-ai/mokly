/**
 * Every page that draws a provider message of the entry screens, as
 * `product-account.spec.ts` holds each one to the toast: one card at the
 * bottom centre with its tone icon and its close control, nothing beside the
 * controls, and every control of the form at rest.
 */

import { causes, providerMessages } from "../fixtures/product-states";

/** One page that draws the registered toast, and what the toast says. */
export interface DrawnToast {
  /** The screen that draws it. */
  id: string;
  /** The role the toast announces itself with: a refusal or a notice. */
  role: "alert" | "status";
  title: string;
  description: string;
  /**
   * The provider control that opens nothing, because the toast says that its
   * way in is not open yet. A refused start can succeed on the next press, so
   * after a refusal every control leads on.
   */
  closed?: string;
}

/** The provider ways in, by the name their controls and messages carry. */
const providers = [
  ["github", "GitHub"],
  ["google", "Google"],
] as const;

/** Both situations of both providers, on sign in and on sign up. */
export const providerToasts: readonly DrawnToast[] = ["sign-in", "sign-up"]
  .flatMap((screen) =>
    providers.map(([slug, name]) => ({ screen, slug, name })),
  )
  .flatMap(({ screen, slug, name }): DrawnToast[] => [
    {
      id: "app/account/" + screen + "/" + slug + "-refused",
      role: "alert",
      title: providerMessages[slug].refused,
      description: causes.busy,
    },
    {
      id: "app/account/" + screen + "/" + slug + "-opens-soon",
      role: "status",
      title: providerMessages[slug].opensSoon,
      description: providerMessages.emailInstead,
      closed: "Continue with " + name,
    },
  ]);
