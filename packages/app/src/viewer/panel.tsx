import { WebModalFrame } from "@firna/ui/modal";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ViewStyle } from "react-native";

import { Action } from "../components/action";
import {
  hiddenFrameHeader,
  overlayFrameBody,
  overlayPanelCap,
  overlaySurface,
} from "../components/overlay-frame";
import { useCompact } from "../layout/viewport";

/**
 * The Canvas depth of a viewer panel over the stage: the 12px floating radius
 * on a pointer surface, where the bottom sheet keeps its own top corners, and
 * the deep shadow on both. The values are the shared Canvas depth sheet's
 * custom properties, so the panel takes the drawings' depth from the same
 * rules; the package modal takes them through its public surface style.
 */
function canvasDepth(compact: boolean): ViewStyle {
  return compact
    ? { boxShadow: "var(--fo-canvas-shadow-deep)" }
    : {
        borderRadius: "var(--fo-canvas-radius)",
        boxShadow: "var(--fo-canvas-shadow-deep)",
      };
}

/** The width of a wide panel's card on a pointer surface, in px. */
const wideWidth = 620;

/**
 * A wide panel's card stands near the top of a pointer surface, as the
 * catalogue's New thread box does, rather than in its middle: `top` below
 * the top of the viewer, 18vh unless the panel says otherwise, which the
 * frame's own 24px inset is part of.
 */
function nearTop(top: string): ViewStyle {
  return {
    marginTop: ("calc(" + top + " - 24px)") as unknown as number,
    marginBottom: "auto",
  };
}

/**
 * The fixed height of a panel whose card must not move as its content
 * changes, such as the command palette's: one CSS length on a pointer
 * surface, another for the compact sheet.
 */
export interface PanelHeight {
  pointer: string;
  compact: string;
}

/** The surface style of a panel of a fixed height. */
function fixedHeight(height: PanelHeight, compact: boolean): ViewStyle {
  const length = (compact ? height.compact : height.pointer) as unknown;
  return {
    height: length as number,
    maxHeight: "none" as unknown as number,
  };
}

/** A body's claim on a part of its panel, which returns the claim's release. */
type Claim = () => () => void;

/** What a body's key footer names: whether a row is active for its keys. */
interface KeyState {
  rowActive: boolean;
}

/**
 * What the panel gives its body: the bar's place for what leads the panel in
 * place of its visible title, the claim that a body makes on that place, the
 * key footer that a body shows, and the panel's own close.
 */
interface PanelSlots {
  lead: HTMLElement | null;
  claimLead: Claim;
  showKeys: (keys: KeyState | undefined) => void;
  close: () => void;
}

const PanelContext = createContext<PanelSlots | null>(null);

/** Whether any body claims one part of the panel, and the claim it makes. */
function useClaims(): [boolean, Claim] {
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((count) => count + 1);
    return () => setClaims((count) => count - 1);
  }, []);
  return [claims > 0, claim];
}

/** Holds a claim for as long as the body that makes it is mounted. */
function useClaim(claim: Claim | undefined): void {
  useEffect(() => claim?.(), [claim]);
}

/**
 * What leads a panel in its bar, in place of the visible title, as the
 * palette's search does: the body renders it, so it keeps its own state, and
 * the bar shows it up to Close. The title stays the document's heading for
 * assistive technology.
 */
export function PanelLead({ children }: { children: ReactNode }) {
  const panel = useContext(PanelContext);
  useClaim(panel?.claimLead);
  return panel?.lead ? createPortal(children, panel.lead) : null;
}

/**
 * The keys of a body whose keys move through its rows, open one and close
 * the panel: while the body renders it, the panel ends with those keys. Move
 * and Open act on the active row, so they show only while `rowActive`.
 */
export function PanelKeys({ rowActive }: { rowActive: boolean }) {
  const showKeys = useContext(PanelContext)?.showKeys;
  useEffect(() => {
    showKeys?.({ rowActive });
    return () => showKeys?.(undefined);
  }, [showKeys, rowActive]);
  return null;
}

/** The panel's own close, as its Close does, for a body that ends it. */
export function usePanelClose(): (() => void) | undefined {
  return useContext(PanelContext)?.close;
}

/**
 * The keys that the footer names, each before what it does, and whether it
 * acts on the active row.
 */
const keyHints = [
  { keys: ["↑", "↓"], does: "Move", onRow: true },
  { keys: ["↵"], does: "Open", onRow: true },
  { keys: ["esc"], does: "Close", onRow: false },
] as const;

/**
 * The keys of a body that shows them, on a strip after the scrolling body:
 * Move and Open while a row is active, and Close always. Like the package's
 * key hint, it is hidden from assistive technology, which the body's own
 * semantics serve. The shared `viewer-canvas-keys.css` hides it on a compact
 * sheet and where no input can hover, because a touch reader has no keys.
 */
function PanelKeyFooter({ rowActive }: KeyState) {
  const shown = keyHints.filter((hint) => rowActive || !hint.onRow);
  return (
    <div className="fo-panel-keys" aria-hidden="true" data-testid="panel-keys">
      {shown.map((hint) => (
        <span key={hint.does} className="fo-panel-key-hint">
          {hint.keys.map((key) => (
            <kbd key={key} className="fo-panel-key">
              {key}
            </kbd>
          ))}
          {hint.does}
        </span>
      ))}
    </div>
  );
}

/**
 * One viewer slot's overlay: the shared modal's centered frame on a pointer
 * surface and a bottom sheet on a compact one, with the panel as the document's
 * subject. The frame supplies the portal, the focus trap, Escape, the backdrop
 * and the inert page beneath; the panel supplies the landmark and the heading,
 * because the frame owns neither. The landmark carries `fo-canvas-panel`, which
 * the shared Canvas panel sheet draws the bar, the body and the rows under. The
 * body can claim the bar's lead, show the key footer, and close the panel.
 *
 * A panel whose bar holds its own row, such as the New thread box's title
 * row, passes it as `header`: the title then stays the document's heading for
 * assistive technology alone. Such a panel can be `wide`, a card of the
 * dialog's own width near the top of the viewer, and can keep its Close for
 * the compact sheet alone, because a pointer surface closes it with Escape or
 * a press outside it. A wide panel can stand at its own `top`, and a panel
 * can keep a fixed `height`, so that its card does not move as its content
 * changes. `className` names the panel for the shared sheets.
 */
export function ViewerPanel({
  id,
  title,
  subtitle,
  header,
  wide = false,
  top = "18vh",
  height,
  closeOnPointer = true,
  className,
  onClose,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  /** The row that the bar holds in place of the visible title. */
  header?: ReactNode;
  /** The dialog's card, 620px wide, near the top of a pointer surface. */
  wide?: boolean;
  /** How far below the top of the viewer a wide card stands. */
  top?: string;
  /** The panel's fixed height, when its card must not move. */
  height?: PanelHeight;
  /** Whether a pointer surface draws Close too, or the compact sheet alone. */
  closeOnPointer?: boolean;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const compact = useCompact();
  const [led, claimLead] = useClaims();
  const [keys, showKeys] = useState<KeyState | undefined>(undefined);
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const slots = useMemo(
    () => ({ lead, claimLead, showKeys, close: onClose }),
    [lead, claimLead, onClose],
  );
  return (
    <WebModalFrame
      title={title}
      onClose={onClose}
      showCloseButton={false}
      size="md"
      scroll={false}
      placement={compact ? "bottom-sheet" : "center"}
      surfaceStyle={[
        overlaySurface(compact, wide ? wideWidth : 480),
        canvasDepth(compact),
        wide && !compact ? nearTop(top) : undefined,
        height ? fixedHeight(height, compact) : undefined,
      ]}
      bodyStyle={overlayFrameBody}
      headerStyle={hiddenFrameHeader}
      testID={"viewer-panel-" + id}
    >
      <main
        id="main"
        className={[
          "fo-viewer-panel-live fo-canvas-panel",
          led ? "fo-canvas-panel-searching" : undefined,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        style={overlayPanelCap(compact, height?.compact)}
      >
        <div className="fo-viewer-panel-bar">
          <div className="fo-viewer-panel-heading">
            <h1
              className={
                led || header !== undefined
                  ? "fo-sr-only"
                  : "fo-viewer-panel-title"
              }
            >
              {title}
            </h1>
            {header}
            {subtitle && !led && (
              <span className="fo-viewer-panel-subtitle">{subtitle}</span>
            )}
            {led && <div className="fo-canvas-panel-search" ref={setLead} />}
          </div>
          {(closeOnPointer || compact) && (
            <Action
              label="Close"
              tone="quiet"
              size="sm"
              onPress={onClose}
              testID={"close-" + id}
            />
          )}
        </div>
        <div className="fo-viewer-panel-body">
          <PanelContext.Provider value={slots}>
            {children}
          </PanelContext.Provider>
        </div>
        {keys && <PanelKeyFooter rowActive={keys.rowActive} />}
      </main>
    </WebModalFrame>
  );
}
