import { WebModalFrame } from "@firna/ui/modal";
import { useEffect } from "react";
import type { ReactNode, RefObject } from "react";
import type { ViewStyle } from "react-native";

import { Action } from "../components/action";
import { Brand } from "../components/brand";

// The dialog is 960px wide, never taller than 90dvh, and never shorter than
// 700px, so a short pane is not mostly empty and most pane switches leave the
// frame where the reader's pointer left it. The minimum yields to the cap on a
// short window, where 90dvh is the smaller of the two. It floats over the stage
// in the Canvas depth: the 12px floating radius and the deep shadow, named by
// the shared Canvas depth sheet's custom properties, which the drawings' dialog
// reads too.
const surfaceStyle: ViewStyle = {
  maxWidth: 960,
  width: "100%",
  minHeight: "min(700px, 90dvh)" as unknown as number,
  maxHeight: "90dvh" as unknown as number,
  borderRadius: "var(--fo-canvas-radius)",
  boxShadow: "var(--fo-canvas-shadow-deep)",
};

// The frame's own header is not drawn: the rail runs the dialog's full height,
// so the pane's heading and Close belong in the pane column beside it, which is
// the bar the catalogue draws. What the frame still renders is the target its
// `aria-labelledby` points at, hidden from view and from assistive technology,
// so the bar's heading is the only one either can reach.
const headerStyle: ViewStyle = { display: "none" };

// A React Native view does not shrink by default, so the frame's body has to
// be told it may: without this it grows to its content and the pane's own
// scroll region never engages inside the capped surface.
const bodyStyle: ViewStyle = {
  padding: 0,
  flexGrow: 1,
  flexShrink: 1,
  minHeight: 0,
};

/**
 * The frame of the settings dialog, which the settings panes and the operator
 * section both draw in: the package's modal frame supplies the portal, the
 * focus trap, the inert page beneath, Escape and the backdrop, while the
 * composition inside it is the catalogue's own — a rail at full height beside
 * one pane, whose bar carries the pane's single heading and Close. Focus lands
 * on the rail's current entry, `activeRef`, not the first rail row.
 */
export function DialogFrame({
  screen,
  title,
  rail,
  onClose,
  activeRef,
  testID,
  closeTestID,
  children,
}: {
  /** The `data-mkc-screen` that names what the dialog draws. */
  screen: string;
  title: string;
  rail: ReactNode;
  onClose: () => void;
  activeRef?: RefObject<HTMLAnchorElement | null>;
  testID: string;
  closeTestID: string;
  children: ReactNode;
}) {
  // The dialog opens before it knows which entry the reader asked for, so the
  // frame's own opening focus lands on the first rail row. Once the entry is
  // known its row takes the focus, which is also a no-op for a reader who
  // arrived by clicking that row.
  useEffect(() => {
    activeRef?.current?.focus();
  }, [screen, activeRef]);
  return (
    <WebModalFrame
      title={title}
      onClose={onClose}
      showCloseButton={false}
      size="lg"
      scroll={false}
      surfaceStyle={surfaceStyle}
      bodyStyle={bodyStyle}
      headerStyle={headerStyle}
      initialFocusRef={activeRef}
      testID={testID}
    >
      <div className="fo-dialog-live" data-mkc-screen={screen}>
        <div className="fo-dialog-rail">{rail}</div>
        <main id="main" className="fo-dialog-pane">
          <div className="fo-dialog-bar">
            <div className="fo-dialog-heading">
              <h1 className="fo-dialog-title">{title}</h1>
            </div>
            <Action
              label="Close"
              tone="quiet"
              size="sm"
              onPress={onClose}
              testID={closeTestID}
            />
          </div>
          <div className="fo-dialog-body">{children}</div>
        </main>
      </div>
    </WebModalFrame>
  );
}

/**
 * The full-screen layer that a compact surface draws in place of the dialog:
 * a bar with its way back or out and the mark, then the heading and the body.
 * `label` names the layer's region.
 */
export function LayerFrame({
  screen,
  label,
  title,
  bar,
  children,
}: {
  screen: string;
  label: string;
  title: string;
  bar: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="folio-root fo-settings-screen" data-mkc-screen={screen}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <main id="main" className="fo-settings-surface">
        <section className="fo-layer" aria-label={label}>
          <div className="fo-layer-bar">
            {bar}
            <Brand />
          </div>
          <div className="fo-layer-body">
            <div className="fo-layer-heading">
              <h1 className="fo-dialog-title">{title}</h1>
            </div>
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}
