import { SkeletonCircle } from "@firna/ui/skeleton";

import { displayName } from "../api/labels";
import type { User } from "../api/types";
import { site } from "../config";
import { dashboardPath } from "../navigation/paths";

import { AppLink } from "./app-link";
import { PersonAvatar } from "./controls";
import { TextBar } from "./placeholders";

/**
 * The Mokly mark, shared by the product chrome and account entry: an outline
 * frame in the current colour behind a signal front layer that carries two
 * short rules. A surface halo, painted under the front layer's fill, parts
 * the layer from the frame.
 */
export function MoklyMark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect
        x="3.6"
        y="3.6"
        width="18.8"
        height="19.8"
        rx="4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <rect
        x="9"
        y="8"
        width="20"
        height="21"
        rx="4.8"
        fill="var(--mk-color-signal)"
        paintOrder="stroke"
        stroke="var(--mk-color-surface)"
        strokeWidth="1.6"
      />
      <path
        d="M14 15h10M14 20h7"
        fill="none"
        stroke="var(--mk-color-on-signal)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Wordmark() {
  return (
    <>
      <MoklyMark size={22} />
      <span>
        mokly<span className="review-period">.</span>
      </span>
    </>
  );
}

/**
 * Inside the product the mark is the identity of the surface, not a
 * destination: every product route already resolves into the viewer.
 */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="review-brand">
      {compact ? <MoklyMark size={22} /> : <Wordmark />}
    </span>
  );
}

/**
 * On the signed-in account screens the mark opens `/dashboard`, which returns
 * the reader to their last project, or to the first step they have left.
 */
export function HomeBrand() {
  return (
    <AppLink href={dashboardPath} className="review-brand" label="Mokly home">
      <Wordmark />
    </AppLink>
  );
}

/** Logged out, the mark leaves for the public site's home. */
export function SiteBrand() {
  return (
    <a className="review-brand" href={site.home} aria-label="Mokly home">
      <Wordmark />
    </a>
  );
}

/** The diameter of the identity's avatar, in px, which its placeholder keeps. */
const identityAvatar = 26;

/**
 * The signed-in identity shown in the account shell's header, by the same
 * rule as the viewer's account trigger: a reader who has set a name is called
 * by it, with their address one hover away as the tooltip, and a reader who
 * has not is called by their address, which is already the whole value.
 */
export function AccountIdentity({ user }: { user: User }) {
  const name = displayName(user);
  return (
    <div className="review-account" title={name ? user.email : undefined}>
      <PersonAvatar name={name ?? user.email} size={identityAvatar} />
      <span>{name ?? user.email}</span>
    </div>
  );
}

/**
 * The identity while the session read that supplies it runs: the avatar at
 * its own size and a bar in the name's line box, in the identity's own frame.
 * Like every placeholder it is hidden from assistive technology.
 */
export function AccountIdentityPlaceholder() {
  return (
    <div className="review-account" aria-hidden="true">
      <SkeletonCircle diameter={identityAvatar} />
      <TextBar width="2.5em" />
    </div>
  );
}
