import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { MockLink } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { SettingsDialog } from "../../../entries/design/settings-dialog.mockup";
import { SettingsLayer } from "../../../entries/design/settings-layer.mockup";
import { Icon } from "../icons";
import type { IconName } from "../icons";
import { Brand } from "../navigation";
import { Action } from "../page-parts";
import { ViewerStage } from "../shell";

/** The operator section's three parts, in the order its rail lists them. */
export const operatorPanes = [
  { id: "overview", title: "Overview", icon: "workspaces" },
  { id: "users", title: "Users", icon: "members" },
  { id: "workspaces", title: "Workspaces", icon: "workspace" },
] as const satisfies readonly {
  id: string;
  title: string;
  icon: IconName;
}[];

export type OperatorPaneId = (typeof operatorPanes)[number]["id"];

/** The catalogue entry that draws one part's canonical screen. */
export function operatorPath(id: OperatorPaneId): string {
  return "product/operator/" + id;
}

/** The viewer that the section opens over, and that Close returns to. */
const viewerPath = "product/viewer/standalone";

/** The rail: one group, with the current part marked. */
function Rail({ current }: { current: OperatorPaneId }) {
  return (
    <nav className="fo-dialog-sections" aria-label="Operator sections">
      <div className="fo-nav-group">
        <span className="fo-group-label">Operator</span>
        <div className="fo-nav">
          {operatorPanes.map((pane) => (
            <MockLink
              key={pane.id}
              className="fo-nav-item"
              to={operatorPath(pane.id)}
              aria-current={current === pane.id ? "page" : undefined}
            >
              <span className="fo-nav-icon">
                <Icon name={pane.icon} />
              </span>
              <span className="fo-nav-label">{pane.title}</span>
            </MockLink>
          ))}
        </div>
      </div>
    </nav>
  );
}

/**
 * The phone's bar: the overview closes the section, and every other part
 * goes back one step, to the overview from a list and to the list from a
 * record.
 */
function LayerBar({ back }: { back?: { to: string; label: string } }) {
  return (
    <>
      {back === undefined ? (
        <Action
          label="Close"
          instance="operator-layer-close"
          tone="quiet"
          size="sm"
          to={viewerPath}
        />
      ) : (
        <MockLink className="fo-layer-back" to={back.to}>
          <Icon name="back" size={16} />
          {back.label}
        </MockLink>
      )}
      <Brand />
    </>
  );
}

/**
 * The operator section in the settings frames: the registered dialog with
 * its rail over the inert viewer stage on desktop, and the registered
 * full-screen layer on a phone. The section reads every tenant's records, so
 * it shows them in the frame that already holds records and sections, and it
 * adds no layout of its own.
 */
export function OperatorSurface({
  pane,
  viewport,
  title,
  screen,
  back,
  children,
}: {
  pane: OperatorPaneId;
  viewport: Viewport;
  title: string;
  /** The catalogue entry this drawing is. */
  screen: string;
  /** Where the phone's bar goes back to; the overview has none and closes. */
  back?: { to: string; label: string };
  children: ReactNode;
}) {
  const heading = <h1 className="fo-dialog-title">{title}</h1>;
  const frame =
    viewport === "desktop" ? (
      <SettingsDialog
        moklyInstance={"operator-" + pane}
        label="Operator"
        rail={<Rail current={pane} />}
        header={heading}
        actions={
          <Action
            label="Close"
            instance="operator-dialog-close"
            tone="quiet"
            size="sm"
            to={viewerPath}
          />
        }
      >
        {children}
      </SettingsDialog>
    ) : (
      <SettingsLayer
        moklyInstance={"operator-" + pane}
        label="Operator"
        bar={<LayerBar back={back} />}
        header={heading}
      >
        {children}
      </SettingsLayer>
    );
  return (
    <div className="folio-root fo-settings-screen" data-mkc-screen={screen}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {viewport === "desktop" && (
        <LayerBeneath className="fo-settings-backdrop folio-root">
          <ViewerStage />
        </LayerBeneath>
      )}
      <main
        id="main"
        className={
          "fo-settings-surface" +
          (viewport === "desktop" ? " fo-settings-overlay" : "")
        }
      >
        {frame}
      </main>
    </div>
  );
}
