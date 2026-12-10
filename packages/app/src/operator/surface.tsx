import type { ReactNode } from "react";

import { AppLink } from "../components/app-link";
import { FullPage } from "../components/full-page";
import type { PageLink } from "../components/full-page";
import { Icon } from "../components/icons";
import type { IconName } from "../components/icons";
import { dashboardPath, operatorPath } from "../navigation/paths";
import type { OperatorPart } from "../navigation/paths";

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

/** The rail: the section's three parts, with the current part marked. */
function Rail({ current }: { current: OperatorPart }) {
  return (
    <nav className="fo-nav" aria-label="Operator sections">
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
    </nav>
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
  back,
  children,
}: {
  /** The part the rail marks: a record marks the list it belongs to. */
  part: OperatorPart;
  /** The `data-mkc-screen` name of the screen the surface draws. */
  screen: string;
  title: string;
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
      title={title}
    >
      {children}
    </FullPage>
  );
}
