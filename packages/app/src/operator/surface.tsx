import type { ReactNode } from "react";

import { displayName } from "../api/labels";
import { AppLink } from "../components/app-link";
import { RecordMark } from "../components/dashboard/record-cells";
import { FullPage } from "../components/full-page";
import type { PageLink } from "../components/full-page";
import { Icon } from "../components/icons";
import type { IconName } from "../components/icons";
import { dashboardPath, operatorPath } from "../navigation/paths";
import type { OperatorPart } from "../navigation/paths";
import { useSession } from "../session/context";

/** The operator section's three parts, in the order its rail lists them. */
export const operatorParts = [
  { id: "overview", title: "Overview", icon: "workspaces" },
  { id: "users", title: "Users", icon: "members" },
  { id: "workspaces", title: "Workspaces", icon: "workspace" },
] as const satisfies readonly {
  id: OperatorPart;
  title: string;
  icon: IconName;
}[];

/**
 * The way back to the product: `/dashboard`, which opens the reader's last
 * project, or onboarding, as for any signed-in reader.
 */
const home: PageLink = { href: dashboardPath, label: "Back to Mokly" };

/**
 * The rail: the section's label over its three parts, with the current part
 * marked.
 */
function Rail({ current }: { current: OperatorPart }) {
  return (
    <nav className="fo-nav-group" aria-label="Operator sections">
      <span className="fo-group-label">Operator</span>
      <div className="fo-nav">
        {operatorParts.map((part) => (
          <AppLink
            key={part.id}
            className="fo-nav-item"
            href={operatorPath(part.id)}
            current={current === part.id}
          >
            <span className="fo-nav-icon">
              <Icon name={part.icon} />
            </span>
            <span className="fo-nav-label">{part.title}</span>
          </AppLink>
        ))}
      </div>
    </nav>
  );
}

/**
 * Who is signed in, at the rail's foot: the operator's initials and address.
 * Until the session read answers, the foot is empty.
 */
function SignedIn() {
  const { state } = useSession();
  if (state.status !== "signed-in") return null;
  const user = state.session.user;
  return (
    <span className="fo-record">
      <span className="fo-page-reader-mark">
        <RecordMark
          kind="person"
          text={displayName(user) ?? user.email}
          size={28}
        />
      </span>
      <span className="fo-record-copy">
        <span className="fo-record-detail">Signed in as</span>
        <span className="fo-record-title">{user.email}</span>
      </span>
    </span>
  );
}

/**
 * The operator section as a Full page: the bar with the wordmark, Operator
 * and Back to Mokly, the rail and the content on a wide surface, and one
 * column under a bar with the way back on a compact one. The section reads
 * every tenant's records, so it takes the window's width for its tables.
 */
export function OperatorSurface({
  part,
  screen,
  title,
  lede,
  documentTitle,
  back,
  children,
}: {
  /** The part the rail marks: a record marks the list it belongs to. */
  part: OperatorPart;
  /** The `data-mkc-screen` name of the screen the surface draws. */
  screen: string;
  /** The page's heading; a record's page draws its own header instead. */
  title?: string;
  /** A muted line under the title. */
  lede?: ReactNode;
  /** What the tab names the page; the title by default. */
  documentTitle?: string;
  /** Where a compact bar goes back to; the overview goes back to Mokly. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <FullPage
      screen={screen}
      section="Operator"
      home={home}
      {...(back === undefined ? {} : { back })}
      rail={<Rail current={part} />}
      railFoot={<SignedIn />}
      {...(title === undefined ? {} : { title })}
      {...(lede === undefined ? {} : { lede })}
      documentTitle={documentTitle ?? title ?? "Operator"}
    >
      {children}
    </FullPage>
  );
}
