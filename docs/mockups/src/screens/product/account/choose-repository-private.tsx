import type { Viewport } from "@mokly/mokly";

import { ChooseRepositoryPage } from "./choose-repository-screen";
import { ownerChosePrivate, planDefault } from "./visibility-choice";

/**
 * The repository step with Private chosen: an owner on the free plan, whose
 * Upgrade starts Stripe's Checkout, with that write, its refusals and the step
 * in the desktop app's window before and after the plan reads Team, then a
 * member, the step on Team, and the step beneath the Checkout landing that
 * Upgrade returns to.
 */

/**
 * An owner chose Private on the free plan: the plan consequence offers
 * Upgrade, and Create project waits disabled until the plan is Team.
 */
export function ChooseRepositoryPrivateScreen(_props: { viewport: Viewport }) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={ownerChosePrivate}
      screen="product/account/choose-repository/private"
    />
  );
}

/** Upgrade's write: the step as the owner left it, with Upgrade busy. */
export function ChooseRepositoryPrivateOpeningScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ ...ownerChosePrivate, upgrade: "opening" }}
      screen="product/account/choose-repository/private/opening"
    />
  );
}

/** Upgrade's write refused while Mokly was busy, with the way back. */
export function ChooseRepositoryPrivateRefusedScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ ...ownerChosePrivate, upgrade: "refused" }}
      screen="product/account/choose-repository/private/refused"
    />
  );
}

/**
 * Upgrade's write refused because the deployment has no billing: the notice
 * that billing opens soon, with no retry.
 */
export function ChooseRepositoryPrivateOpensSoonScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ ...ownerChosePrivate, upgrade: "opens-soon" }}
      screen="product/account/choose-repository/private/opens-soon"
    />
  );
}

/**
 * The same owner in the desktop app's window, whose Upgrade opens Checkout in
 * the browser and carries the external glyph. The window stays on the step,
 * so Upgrade leads to the step in the window once the plan reads Team.
 */
export function ChooseRepositoryPrivateDesktopScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={ownerChosePrivate}
      host="window"
      screen="product/account/choose-repository/private/desktop"
    />
  );
}

/**
 * The same window after Checkout: it read the plan again when it got focus,
 * and the plan reads Team. Private stays chosen, the plan line and Upgrade
 * are gone, and Create project is enabled.
 */
export function ChooseRepositoryPrivateDesktopTeamScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ ...ownerChosePrivate, plan: "team" }}
      host="window"
      screen="product/account/choose-repository/private/desktop/team"
    />
  );
}

/**
 * A member chose Private on the free plan: only an owner starts Checkout, so
 * the consequence says to ask one, and Create project waits disabled.
 */
export function ChooseRepositoryPrivateMemberScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ ...ownerChosePrivate, role: "member" }}
      screen="product/account/choose-repository/private/member"
    />
  );
}

/** A workspace on Team: the choice starts at Private and needs no plan line. */
export function ChooseRepositoryTeamScreen(_props: { viewport: Viewport }) {
  return (
    <ChooseRepositoryPage
      state="default"
      choice={{ visibility: planDefault("team"), plan: "team", role: "owner" }}
      screen="product/account/choose-repository/private/team"
    />
  );
}

/**
 * The step beneath the settings dialog of the Checkout landing that the
 * owner's Upgrade returns to: the page the reader left, Private chosen and
 * still on the free plan while the pane confirms the plan, which Close
 * returns to.
 */
export function RepositoryStepBeneath() {
  return (
    <ChooseRepositoryPage state="default" choice={ownerChosePrivate} beneath />
  );
}
