import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";

import { AccountShell } from "./account-shell";
import { RepositoryForm } from "./choose-repository-form";
import type { RepositoryActivity } from "./choose-repository-form";
import { PublishWithCli } from "./cli-link";
import type { Accounts } from "./repository-field";
import { ownerChosePrivate, planDefault } from "./visibility-choice";
import type { VisibilitySetting } from "./visibility-choice";

/**
 * The step for a workspace with two connected accounts unless a drawing says
 * otherwise. The route draws it only for a connected workspace, which is the
 * CLI form it offers, and a project made from an installed repository builds.
 * While the step reads, where the line to the CLI form leads is not known yet,
 * so the line draws its words as text. Beneath the settings dialog of the
 * Checkout landing that its Upgrade returns to, the step keeps the answers
 * the reader gave.
 */
function ChooseRepositoryPage({
  state,
  accounts = "several",
  open,
  slugRefused,
  activity,
  choice,
  beneath,
  screen,
}: {
  state: ScreenState;
  accounts?: Accounts;
  open?: boolean;
  slugRefused?: boolean;
  activity?: RepositoryActivity;
  choice?: VisibilitySetting;
  beneath?: boolean;
  screen?: string;
}) {
  const frame = {
    id: screen ?? stateScreenPath("product/account/choose-repository", state),
    title: "Choose a repository",
    identity: { kind: "signed-in" },
    step: 3,
    beneath,
  } as const;
  const body = (waiting?: ReactNode) => (
    <RepositoryForm
      state={state}
      accounts={accounts}
      open={open}
      slugRefused={slugRefused}
      activity={activity}
      waiting={waiting}
      choice={choice}
    />
  );
  return state === "loading" ? (
    <AccountShell
      {...frame}
      wait="Loading repositories"
      below={<PublishWithCli waiting />}
    >
      {(name) => body(name)}
    </AccountShell>
  ) : (
    <AccountShell
      {...frame}
      below={<PublishWithCli installation="connected" />}
    >
      {body()}
    </AccountShell>
  );
}

export function ChooseRepositoryScreen(_props: { viewport: Viewport }) {
  return <ChooseRepositoryPage state="default" />;
}

export function ChooseRepositoryEmptyScreen(_props: { viewport: Viewport }) {
  return <ChooseRepositoryPage state="empty" />;
}

/** The workspace and repository reads: the step's own form, waiting. */
export function ChooseRepositoryLoadingScreen(_props: { viewport: Viewport }) {
  return <ChooseRepositoryPage state="loading" />;
}

export function ChooseRepositoryErrorScreen(_props: { viewport: Viewport }) {
  return <ChooseRepositoryPage state="error" />;
}

export function ChooseRepositorySlugTakenScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      slugRefused
      screen="product/account/choose-repository/slug-taken"
    />
  );
}

export function ChooseRepositorySuggestionErrorScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      activity="suggestion-error"
      screen="product/account/choose-repository/slug-taken/empty"
    />
  );
}

export function ChooseRepositorySuggestionLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      activity="suggestion-loading"
      screen="product/account/choose-repository/suggestion-loading"
    />
  );
}

/** Create project's write: the form, with the control busy. */
export function ChooseRepositoryCreatingScreen(_props: { viewport: Viewport }) {
  return (
    <ChooseRepositoryPage
      state="default"
      activity="creating"
      screen="product/account/choose-repository/creating"
    />
  );
}

/** The grouped select open, one titled section per connected account. */
export function ChooseRepositoryOpenScreen(_props: { viewport: Viewport }) {
  return (
    <ChooseRepositoryPage
      state="default"
      open
      screen="product/account/choose-repository/open"
    />
  );
}

/** A workspace with one connected account: the select is flat. */
export function ChooseRepositoryOneAccountScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <ChooseRepositoryPage
      state="default"
      accounts="one"
      screen="product/account/choose-repository/one-account"
    />
  );
}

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
