import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";

import { Icon } from "../icons";

/**
 * The head of a record's page: on a wide page the list it came from as a
 * crumb, then the record's large mark, its name as the page's heading, a
 * muted line beneath it, its badges, and an optional link at the end, such
 * as the customer in the Stripe Dashboard. A phone's bar already goes back
 * to the list, so a phone draws no crumb.
 */
export function DetailHeader({
  crumb,
  mark,
  name,
  detail,
  badges,
  aside,
}: {
  crumb?: { to: string; label: string };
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
        <MockLink className="fo-crumb" to={crumb.to}>
          {crumb.label}
          <Icon name="next" size={13} />
        </MockLink>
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
