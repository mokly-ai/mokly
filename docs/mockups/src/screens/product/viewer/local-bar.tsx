import type { Viewport } from "@mokly/mokly";

import { localCopy, localRepository } from "../../../fixtures/local-mode";
import { Icon } from "../icons";
import { LocalGlyph } from "../local-icons";
import { Brand } from "../navigation";
import { Action } from "../page-parts";

import { AccountTrigger, defaultReader } from "./account-trigger";
import { MoreTrigger } from "./bar-actions";
import { CheckoutPill } from "./local-pill";
import type { CheckoutShows } from "./local-pill";
import { slotBars, slotClass } from "./published-bar";
import type { SlotBar } from "./published-bar";

// status: "ahead" (local mode)

/**
 * The cloud's slot content in local mode, in the ready viewer's package slots
 * and in the cloud's own bar above a stage card. The start holds the
 * repository, the middle the checkout pill, and the end the reader's avatar,
 * or Sign in while the app is signed out. History, Share and New branch's +
 * are left out, because a checkout has no publication and its sessions start
 * on the Agent tab. The compact bar keeps the pill and More.
 */

/** The drawing of the local switcher, which the checkout pill opens. */
export const localSwitcherPath = "product/viewer/standalone/local/switcher";

/** The drawing of local mode's open More, which the compact bar's More opens. */
export const localMorePath = "product/viewer/standalone/local/more";

/** The drawing of the Repositories panel, which the repository control opens. */
export const localRepositoriesPath =
  "product/viewer/standalone/local/repositories";

/** Whether the app is signed in to Mokly, which only the bar's end shows. */
export type LocalSignIn = "signed-in" | "signed-out";

/** The drawing of Sign in in the Mac app, which Sign in leads to. */
const signInPath = "product/account/sign-in/mac-app";

/**
 * The repository on the full bar: the folder glyph, the folder's name and
 * the switcher's chevron, as one quiet Button, in the project trigger's place.
 * It opens the Repositories panel, which `to` names where a drawing links it.
 */
function RepositoryTrigger({ to }: { to?: string }) {
  return (
    <span className="fo-top-variable-control" title={localRepository.folder}>
      <Action
        instance="local-repository"
        label={localRepository.name}
        whole={localRepository.name + ", " + localRepository.folder}
        tone="quiet"
        size="sm"
        block
        singleLine
        {...(to === undefined ? {} : { to })}
        content={
          <span className="fo-canvas-pill-content">
            <LocalGlyph name="folder" size={14} />
            {localRepository.name}
            <Icon name="switcher" size={14} />
          </span>
        }
      />
    </span>
  );
}

/** Sign in, which opens the approval page in the browser. */
function SignInTrigger({ to }: { to?: string }) {
  return (
    <Action
      instance="local-sign-in"
      label={localCopy.signIn}
      tone="secondary"
      size="sm"
      icon="external"
      singleLine
      {...(to === undefined ? {} : { to })}
    />
  );
}

/** The full bar's end: the reader's avatar, or Sign in. */
function Identity({ signIn, link }: { signIn: LocalSignIn; link: boolean }) {
  return signIn === "signed-in" ? (
    <AccountTrigger account={defaultReader} />
  ) : (
    <SignInTrigger {...(link ? { to: signInPath } : {})} />
  );
}

/** The `topBarStart` slot: the repository on the full bar. */
export function LocalSlotStart({ viewport }: { viewport: Viewport }) {
  return slotBars(viewport)
    .filter((bar) => !bar.compact)
    .map((bar) => (
      <div
        key={bar.part ?? "full"}
        className={slotClass("fo-package-slot-start", bar)}
      >
        <span className="fo-top-slot fo-top-project">
          <RepositoryTrigger />
        </span>
      </div>
    ));
}

/** The `topBarCenter` slot: the checkout pill of each composition. */
export function LocalSlotCenter({
  viewport,
  shows,
  branch,
}: {
  viewport: Viewport;
  shows: CheckoutShows;
  branch?: string;
}) {
  return slotBars(viewport).map((bar) => (
    <div
      key={bar.part ?? "compact"}
      className={slotClass("fo-package-slot-center", bar)}
    >
      <span className="fo-package-publication">
        <CheckoutPill
          bar={bar}
          shows={shows}
          {...(branch === undefined ? {} : { branch })}
        />
      </span>
    </div>
  ));
}

/** One composition's end: the identity on the full bar, More on the compact. */
function EndSlot({ bar, signIn }: { bar: SlotBar; signIn: LocalSignIn }) {
  return (
    <div className={slotClass("fo-package-slot-end", bar)}>
      {bar.compact ? (
        <MoreTrigger />
      ) : (
        <span className="fo-top-slot fo-top-fixed">
          <Identity signIn={signIn} link={false} />
        </span>
      )}
    </div>
  );
}

/** The `topBarEnd` slot: the identity, or More on the compact bar. */
export function LocalSlotEnd({
  viewport,
  signIn,
}: {
  viewport: Viewport;
  signIn: LocalSignIn;
}) {
  return slotBars(viewport).map((bar) => (
    <EndSlot key={bar.part ?? "compact"} bar={bar} signIn={signIn} />
  ));
}

/**
 * The cloud's own bar in local mode, over a stage card: the cloud's mark,
 * the repository, the checkout pill and the identity on the full bar, and
 * the mark, the pill and More on the compact bar, in the composition of the
 * cloud's fallback bar. Here the pill opens the local switcher's drawing, and
 * the repository the Repositories panel's.
 */
export function LocalBar({
  viewport,
  shows,
  signIn,
  branch,
}: {
  viewport: Viewport;
  shows: CheckoutShows;
  signIn: LocalSignIn;
  branch?: string;
}) {
  const pills = slotBars(viewport).map((bar) => (
    <CheckoutPill
      key={bar.part ?? "compact"}
      bar={bar}
      shows={shows}
      to={localSwitcherPath}
      {...(branch === undefined ? {} : { branch })}
    />
  ));
  if (viewport === "mobile")
    return (
      <div className="fo-top-bar">
        <Brand compact />
        <span className="fo-top-slot fo-top-grow fo-compact-publication">
          {pills}
        </span>
        <span className="fo-top-slot fo-top-trail">
          <MoreTrigger to={localMorePath} />
        </span>
      </div>
    );
  return (
    <div className="fo-top-bar">
      <span className="fo-top-slot">
        <Brand compact />
        <span className="fo-top-project fo-full-bar-only">
          <RepositoryTrigger to={localRepositoriesPath} />
        </span>
      </span>
      <span className="fo-top-slot fo-top-grow fo-full-bar-state">{pills}</span>
      <span className="fo-top-slot fo-top-trail">
        <span className="fo-top-fixed fo-full-bar-only">
          <Identity signIn={signIn} link />
        </span>
        <span className="fo-top-fixed fo-compact-bar-only">
          <MoreTrigger to={localMorePath} />
        </span>
      </span>
    </div>
  );
}
