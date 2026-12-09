import { useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { Action } from "../components/action";
import { AppLink } from "../components/app-link";
import { Icon } from "../components/icons";
import type { IconName } from "../components/icons";
import { useDocumentTitle } from "../layout/document-title";
import { useCompact } from "../layout/viewport";
import { dashboardPath, operatorPath } from "../navigation/paths";
import type { OperatorPart } from "../navigation/paths";
import { ViewerMain } from "../screens/viewer/body";
import { DialogFrame, LayerFrame } from "../settings/frames";
import { ViewerStage } from "../viewer/placeholder";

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

/** The rail: one group, with the current part marked and focused. */
function Rail({
  current,
  activeRef,
}: {
  current: OperatorPart;
  activeRef: RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <nav className="fo-dialog-sections" aria-label="Operator sections">
      <div className="fo-nav-group">
        <span className="fo-group-label">Operator</span>
        <div className="fo-nav">
          {operatorParts.map((part) => (
            <AppLink
              key={part.id}
              className="fo-nav-item"
              href={operatorPath(part.id)}
              current={current === part.id}
              linkRef={current === part.id ? activeRef : undefined}
            >
              <span className="fo-nav-icon">
                <Icon name={part.icon} />
              </span>
              <span className="fo-nav-label">{part.title}</span>
            </AppLink>
          ))}
        </div>
      </div>
    </nav>
  );
}

/**
 * The phone's bar: the overview closes the section, and every other screen
 * goes back one step, to the overview from a list and to the list from a
 * record.
 */
function LayerBar({ back }: { back?: { href: string; label: string } }) {
  return back === undefined ? (
    <Action
      label="Close"
      tone="quiet"
      size="sm"
      href={dashboardPath}
      testID="close-operator"
    />
  ) : (
    <AppLink className="fo-layer-back" href={back.href}>
      <Icon name="back" size={16} />
      {back.label}
    </AppLink>
  );
}

/**
 * The operator section in the settings frames: the dialog with its own rail
 * over the blank stage on a wide surface, and the full-screen layer on a
 * compact one. Close, Escape and the backdrop open the dashboard, because the
 * section has no page of its own beneath it.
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
  /** Where the phone's bar goes back to; the overview has none and closes. */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const router = useRouter();
  const compact = useCompact();
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const close = useCallback(() => router.push(dashboardPath), [router]);
  useDocumentTitle(title);
  if (compact)
    return (
      <LayerFrame
        screen={screen}
        label="Operator"
        title={title}
        bar={<LayerBar back={back} />}
      >
        {children}
      </LayerFrame>
    );
  return (
    <div className="folio-root fo-viewer-screen">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <ViewerMain beneath>
        <ViewerStage />
      </ViewerMain>
      <DialogFrame
        screen={screen}
        title={title}
        rail={<Rail current={part} activeRef={activeRef} />}
        onClose={close}
        activeRef={activeRef}
        testID="operator-dialog"
        closeTestID="close-operator"
      >
        {children}
      </DialogFrame>
    </div>
  );
}
