import type { ReactNode, RefObject } from "react";

import { Action } from "../components/action";
import { AppLink } from "../components/app-link";
import { Icon } from "../components/icons";

import { DialogFrame, LayerFrame } from "./frames";
import { sections } from "./panes";
import type { PaneDefinition, SurfaceId } from "./panes";
import { paneRoute } from "./routes";
import type { SettingsScopeSlugs } from "./routes";

/**
 * The section rail. A pane whose address the surface does not know yet draws
 * its entry itself, disabled and with no link, as a control with a known
 * label does while a read runs, so no entry leads anywhere but its pane.
 */
function Rail({
  current,
  available,
  href,
  goToPane,
  activeRef,
}: {
  current: SurfaceId;
  available: readonly PaneDefinition[];
  href: (pane: SurfaceId) => string | undefined;
  goToPane: (pane: SurfaceId) => void;
  activeRef?: RefObject<HTMLAnchorElement | null>;
}) {
  return (
    <nav className="fo-dialog-sections" aria-label="Settings sections">
      {sections
        .filter((section) => available.some((pane) => pane.section === section))
        .map((section) => (
          <div className="fo-nav-group" key={section}>
            <span className="fo-group-label">{section}</span>
            <div className="fo-nav">
              {available
                .filter((pane) => pane.section === section)
                .map((pane) => {
                  const address = href(pane.id);
                  const entry = (
                    <>
                      <span className="fo-nav-icon">
                        <Icon name={pane.icon} />
                      </span>
                      <span className="fo-nav-label">{pane.title}</span>
                    </>
                  );
                  return address === undefined ? (
                    <a
                      key={pane.id}
                      className="fo-nav-item"
                      role="link"
                      aria-disabled="true"
                    >
                      {entry}
                    </a>
                  ) : (
                    <AppLink
                      key={pane.id}
                      className="fo-nav-item"
                      href={address}
                      current={current === pane.id}
                      onPress={() => goToPane(pane.id)}
                      linkRef={current === pane.id ? activeRef : undefined}
                    >
                      {entry}
                    </AppLink>
                  );
                })}
            </div>
          </div>
        ))}
    </nav>
  );
}

/**
 * The desktop presentation: the settings rail beside one pane, in the dialog
 * frame that `frames.tsx` draws. Focus lands on the pane the reader asked for,
 * not the first rail row.
 */
export function SettingsDialog({
  pane,
  title,
  available,
  href,
  goToPane,
  onClose,
  activeRef,
  children,
}: {
  pane: SurfaceId;
  title: string;
  available: readonly PaneDefinition[];
  /** Each pane's address, or nothing while the surface does not know it. */
  href: (pane: SurfaceId) => string | undefined;
  goToPane: (pane: SurfaceId) => void;
  onClose: () => void;
  activeRef?: RefObject<HTMLAnchorElement | null>;
  children: ReactNode;
}) {
  return (
    <DialogFrame
      screen={"settings-" + pane}
      title={title}
      onClose={onClose}
      activeRef={activeRef}
      testID="settings-dialog"
      closeTestID="close-settings"
      rail={
        <Rail
          current={pane}
          available={available}
          href={href}
          goToPane={goToPane}
          activeRef={activeRef}
        />
      }
    >
      {children}
    </DialogFrame>
  );
}

/**
 * The compact presentation: the same pane component as a full-screen route,
 * whose bar returns to the settings index or closes settings.
 */
export function SettingsLayer({
  pane,
  title,
  back,
  children,
}: {
  pane: SurfaceId;
  title: string;
  back: { label: string; href: string; onPress?: () => void };
  children: ReactNode;
}) {
  return (
    <LayerFrame
      screen={"settings-" + pane}
      label="Settings"
      title={title}
      bar={
        pane === "sections" ? (
          <Action
            label={back.label}
            tone="quiet"
            size="sm"
            href={back.onPress ? undefined : back.href}
            onPress={back.onPress}
            testID="close-settings"
          />
        ) : (
          <AppLink
            className="fo-layer-back"
            href={back.href}
            onPress={back.onPress}
          >
            <Icon name="back" size={16} />
            {back.label}
          </AppLink>
        )
      }
    >
      {children}
    </LayerFrame>
  );
}

/** The durable route form of a pane, for the mobile layer's own links. */
export function layerHref(scope: SettingsScopeSlugs) {
  return (pane: SurfaceId) => paneRoute(pane, scope);
}
