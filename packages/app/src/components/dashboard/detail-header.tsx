import { SkeletonBar, SkeletonCircle } from "@firna/ui/skeleton";
import type { ReactNode } from "react";

import { AppLink } from "../app-link";
import { Icon } from "../icons";

/** The size of a record page's large mark, in px. */
export const largeMark = 56;

/**
 * A record page's large mark while its read runs: the avatar's circle for a
 * person and the mark's rounded square for a workspace, at the mark's size,
 * hidden from assistive technology like every placeholder.
 */
export function MarkPlaceholder({ kind }: { kind: "person" | "workspace" }) {
  return (
    <span className="fo-detail-mark-wait" aria-hidden="true">
      {kind === "person" ? (
        <SkeletonCircle diameter={largeMark} />
      ) : (
        <SkeletonBar width={largeMark} height={largeMark} radius="md" />
      )}
    </span>
  );
}

/**
 * The head of a record's page, as the catalogue's
 * `dashboard/detail-header.tsx` draws it: on a wide page the list it came
 * from as a crumb, then the record's large mark, its name as the page's one
 * heading, a muted line beneath it, its badges, and an optional link at the
 * end, such as the customer in the Stripe Dashboard.
 */
export function DetailHeader({
  crumb,
  mark,
  name,
  detail,
  badges,
  aside,
}: {
  /** The list the record came from; a phone's bar already goes back to it. */
  crumb?: { href: string; label: string };
  mark: ReactNode;
  /** The heading's content: the name, or a bar and the wait's name. */
  name: ReactNode;
  detail?: ReactNode;
  badges?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header className="fo-detail-head">
      {crumb === undefined ? null : (
        <AppLink className="fo-crumb" href={crumb.href}>
          {crumb.label}
          <Icon name="next" size={13} />
        </AppLink>
      )}
      <div className="fo-detail-main">
        <span className="fo-detail-mark">{mark}</span>
        <div className="fo-detail-copy">
          <h1 className="fo-detail-name">{name}</h1>
          {detail === undefined ? null : (
            <span className="fo-detail-line">{detail}</span>
          )}
          {badges === undefined ? null : (
            <span className="fo-detail-badges">{badges}</span>
          )}
        </div>
        {aside === undefined ? null : (
          <div className="fo-detail-aside">{aside}</div>
        )}
      </div>
    </header>
  );
}
