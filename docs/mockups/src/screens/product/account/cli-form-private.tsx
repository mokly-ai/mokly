import type { Viewport } from "@mokly/mokly";

import { CliFormPage } from "./cli-form-screen";
import { ownerChosePrivate, planDefault } from "./visibility-choice";

/**
 * The CLI form with Private chosen, for the workspace with its two accounts:
 * an owner on the free plan, whose Upgrade starts Stripe's Checkout, with
 * that write and its refusal, then a member, the form on Team, and the form
 * beneath the Checkout landing that Upgrade returns to. The repository step
 * draws the notice for a deployment with no billing and the desktop app's
 * window, which the two forms share through the Visibility choice.
 */

/**
 * An owner chose Private on the free plan: the plan consequence offers
 * Upgrade, and Create project waits disabled until the plan is Team.
 */
export function CliFormPrivateScreen(_props: { viewport: Viewport }) {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={ownerChosePrivate}
      screen="product/account/choose-repository/cli/private"
    />
  );
}

/** Upgrade's write: the form as the owner left it, with Upgrade busy. */
export function CliFormPrivateOpeningScreen(_props: { viewport: Viewport }) {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={{ ...ownerChosePrivate, upgrade: "opening" }}
      screen="product/account/choose-repository/cli/private/opening"
    />
  );
}

/** Upgrade's write refused while Mokly was busy, with the way back. */
export function CliFormPrivateRefusedScreen(_props: { viewport: Viewport }) {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={{ ...ownerChosePrivate, upgrade: "refused" }}
      screen="product/account/choose-repository/cli/private/refused"
    />
  );
}

/**
 * A member chose Private on the free plan: only an owner starts Checkout, so
 * the consequence says to ask one, and Create project waits disabled.
 */
export function CliFormPrivateMemberScreen(_props: { viewport: Viewport }) {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={{ ...ownerChosePrivate, role: "member" }}
      screen="product/account/choose-repository/cli/private/member"
    />
  );
}

/**
 * A workspace on Team: the choice starts at Private and needs no plan line,
 * and Create project leads to the private project, which cannot build.
 */
export function CliFormTeamScreen(_props: { viewport: Viewport }) {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={{ visibility: planDefault("team"), plan: "team", role: "owner" }}
      screen="product/account/choose-repository/cli/private/team"
    />
  );
}

/**
 * The form beneath the settings dialog of the Checkout landing that the
 * owner's Upgrade returns to: the page the reader left, Private chosen and
 * still on the free plan while the pane confirms the plan, which Close
 * returns to.
 */
export function CliFormBeneath() {
  return (
    <CliFormPage
      state="default"
      installation="connected"
      choice={ownerChosePrivate}
      beneath
    />
  );
}
