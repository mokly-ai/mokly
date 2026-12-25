/**
 * The dock of the compact layout: a raised group named `Canvas controls`
 * that floats at the bottom centre of the canvas, with 44px targets.
 * Catalogue opens the catalogue sheet. The right panel's current tab, which
 * names what a tap on a frame does, opens the panel sheet: Browse with an
 * open eye, Inspect with a pointer, Changes with a split frame, or a host's
 * own tab, which the dock names by the host's glyph and label. A host's label
 * that is too long for the dock ends in an ellipsis. Fit refits the
 * shown frame. The Keyboard shortcuts button ends the dock on a device whose
 * primary pointer is fine. The dock shows below the layout breakpoint only,
 * where it takes the zoom pill's place. In a static depiction that runs no script,
 * each control is a picture of itself.
 */

import type { ReactNode, Ref } from "react";

import { CanvasIcon, type CanvasIconName } from "../icons/canvas-icons.js";
import type { KeyHints } from "../key-tooltip/key-tooltip.js";
import { KeysButton } from "../keys-button/keys-button.js";

/** A tab of the right panel, which the dock names and opens. */
export type CanvasDockTab = "browse" | "changes" | "inspect";

/** A host's own tab of the right panel, as the dock names it. */
export interface CanvasDockHostTab {
  /** The tab's glyph, which the dock draws before the label. */
  icon: ReactNode;
  label: string;
}

/** The name and the glyph of each tab, as the dock shows it. */
const TABS: Readonly<
  Record<CanvasDockTab, { icon: CanvasIconName; label: string }>
> = {
  browse: { icon: "browse", label: "Browse" },
  changes: { icon: "changes", label: "Changes" },
  inspect: { icon: "inspect", label: "Inspect" },
};

/** The control of the shown tab: its name, its glyph and its label. */
function shownTab(tab: CanvasDockTab | CanvasDockHostTab): {
  control: string;
  glyph: ReactNode;
  label: string;
} {
  if (typeof tab !== "string")
    return { control: "host", glyph: tab.icon, label: tab.label };
  const { icon, label } = TABS[tab];
  return { control: tab, glyph: <CanvasIcon name={icon} size={19} />, label };
}

/**
 * The picture of a control in a static depiction: the control's look,
 * named by what it would do, with no tab stop and no pointer.
 */
function DockPicture({
  children,
  className = "mbk-dock-control mbk-reset",
  control,
  label,
}: {
  children: ReactNode;
  className?: string;
  control: string;
  label: string;
}) {
  return (
    <span
      aria-label={label}
      className={className}
      data-dock-control={control}
      role="img"
      title={label}
    >
      {children}
    </span>
  );
}

export function CanvasDock({
  catalogueRef,
  interactive = true,
  keyHints,
  onCatalogue,
  onFit,
  onKeys,
  onTab,
  tab,
  tabRef,
}: {
  /** Receives Catalogue, which the host focuses when a sheet closes. */
  catalogueRef?: Ref<HTMLButtonElement> | undefined;
  /**
   * Whether the controls are buttons, as they are by default. A static
   * depiction that runs no script sets `false`, which draws each control as
   * a picture of itself; the refs then receive nothing.
   */
  interactive?: boolean;
  /** The key of the Keyboard shortcuts button, which its tooltip names. */
  keyHints?: KeyHints<"keys"> | undefined;
  /** Receives each press of Catalogue. */
  onCatalogue(): void;
  /**
   * Receives each press of Fit. Without it the dock has no Fit, as while the
   * canvas holds no section.
   */
  onFit?: (() => void) | undefined;
  /**
   * Receives each press of the Keyboard shortcuts button, which shows only
   * on a device whose primary pointer is fine. Without it the dock has no
   * button.
   */
  onKeys?: (() => void) | undefined;
  /** Receives each press of the tab. */
  onTab?: (() => void) | undefined;
  /**
   * The right panel's current tab: Inspect, Changes, or a host's own tab.
   * Without it the dock holds no tab, as with nothing selected.
   */
  tab?: CanvasDockTab | CanvasDockHostTab | undefined;
  /** Receives the tab's control, which the host focuses when a sheet closes. */
  tabRef?: Ref<HTMLButtonElement> | undefined;
}) {
  const shown = tab === undefined ? undefined : shownTab(tab);
  const catalogue = (
    <>
      <CanvasIcon name="layers" size={19} />
      Catalogue
    </>
  );
  const tabContent = shown && (
    <>
      {shown.glyph}
      <span className="mbk-dock-label mbk-reset">{shown.label}</span>
    </>
  );
  const fit = <CanvasIcon name="fit" size={19} />;
  return (
    <div
      aria-label="Canvas controls"
      className="mbk-dock mbk-reset"
      data-canvas-dock=""
      role="group"
    >
      {interactive ? (
        <button
          className="mbk-dock-control mbk-reset"
          data-dock-control="catalogue"
          onClick={onCatalogue}
          ref={catalogueRef}
          type="button"
        >
          {catalogue}
        </button>
      ) : (
        <DockPicture control="catalogue" label="Catalogue">
          {catalogue}
        </DockPicture>
      )}
      {shown === undefined ? null : (
        <>
          <span aria-hidden="true" className="mbk-dock-rule mbk-reset" />
          {interactive ? (
            <button
              className="mbk-dock-control mbk-reset"
              data-dock-control={shown.control}
              onClick={onTab}
              ref={tabRef}
              type="button"
            >
              {tabContent}
            </button>
          ) : (
            <DockPicture control={shown.control} label={shown.label}>
              {tabContent}
            </DockPicture>
          )}
        </>
      )}
      {onFit === undefined ? null : (
        <>
          <span aria-hidden="true" className="mbk-dock-rule mbk-reset" />
          {interactive ? (
            <button
              aria-label="Fit"
              className="mbk-dock-control mbk-dock-fit mbk-reset"
              data-dock-control="fit"
              onClick={onFit}
              title="Fit"
              type="button"
            >
              {fit}
            </button>
          ) : (
            <DockPicture
              className="mbk-dock-control mbk-dock-fit mbk-reset"
              control="fit"
              label="Fit"
            >
              {fit}
            </DockPicture>
          )}
        </>
      )}
      {onKeys === undefined ? null : (
        <KeysButton
          keyHints={keyHints}
          onPress={interactive ? onKeys : undefined}
          presentation="dock"
        />
      )}
    </div>
  );
}
