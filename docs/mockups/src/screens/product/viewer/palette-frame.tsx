import { InputFrame } from "@firna/ui/input";
import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { staticNoop } from "../../../components/static-controls";
import { Panel } from "../../../entries/layout/panel.mockup";
import type { PaletteTab } from "../../../fixtures/command-palette";
import {
  paletteTabLabels,
  paletteTabPaths,
  palettePlaceholders,
  paletteTabs,
  phonePlaceholders,
} from "../../../fixtures/command-palette";
import { publication } from "../../../fixtures/publications";
import { icons } from "../icons";
import { Action } from "../page-parts";

import { ViewerChrome } from "./chrome";
import { KeyStrip } from "./panel-screen";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess } from "./published-viewer-types";

/** The palette's name, which its dialog and its heading carry. */
const title = "Search";

/**
 * The one search field of the palette, in the bar in place of a visible
 * title, as the switcher's search is: the package's plain field with the
 * search glyph. Its placeholder names what the open tab finds. It draws no
 * ring of its own, because the active row draws the focus. While the open
 * tab's read runs or after it failed, the field stays enabled, because the
 * other tabs can still be searched.
 */
function PaletteSearch({
  tab,
  query,
  viewport,
}: {
  tab: PaletteTab;
  query: string;
  viewport: Viewport;
}) {
  const placeholder = (
    viewport === "mobile" ? phonePlaceholders : palettePlaceholders
  )[tab];
  return (
    <InputFrame
      nativeID="palette-search"
      accessibilityLabel={title}
      placeholder={placeholder}
      prefixIcon={icons.search}
      variant="plain"
      focusIndicator="none"
      size={viewport === "mobile" ? "lg" : "md"}
      value={query}
      onChangeText={staticNoop}
      autoComplete="off"
    />
  );
}

/**
 * The tabs under the field, each a link to the palette open on that tab, in
 * the order All, Threads, History, Screens and Actions. The open tab takes
 * the filled background. The query stays when the reader changes the tab.
 */
function PaletteTabs({ tab }: { tab: PaletteTab }) {
  return (
    <nav className="fo-palette-tabs" aria-label="Search in">
      {paletteTabs.map((each) => (
        <MockLink
          key={each}
          className="fo-palette-tab"
          to={paletteTabPaths[each]}
          aria-current={each === tab ? "page" : undefined}
        >
          {paletteTabLabels[each]}
        </MockLink>
      ))}
    </nav>
  );
}

/**
 * The viewer beneath the palette, as one value: its subject, which the pill
 * names with any newer commit that the bar offers, what its reader has of
 * the agents panel and of Comments, and the drawing of that viewer, which
 * Close returns to, or none where no drawing shows it.
 */
export interface PaletteViewer {
  subject: PublishedSubject;
  access: AgentAccess;
  commentsTab?: boolean;
  close: string | undefined;
}

/** The ready viewer of Cal's branch, which the palette opens over. */
const readyViewer: PaletteViewer = {
  subject: {
    label: publication.branch,
    meta: { sha: publication.sha },
    kind: "branch",
  },
  access: "start",
  close: "app/viewer/branch",
};

/**
 * The command palette over the ready viewer: one search over the threads,
 * the branches and the pull requests, the history of the open branch, the screens of its
 * catalogue and the viewer's actions. A desktop draws it as a dialog near the
 * top of the window, over the dimmed viewer, with the key strip at its foot.
 * A phone draws it as the panel's bottom sheet, without keys. The viewer
 * beneath is inert, and the palette is the document's main landmark.
 *
 * `screen` names the drawing, and `rowActive` says whether a row is active
 * for the keys, which decides whether the strip names Move and Open.
 * `beneath` is the viewer under the palette, by default Cal's branch.
 */
export function PaletteScreen({
  screen,
  tab,
  query = "",
  viewport,
  rowActive,
  beneath = readyViewer,
  children,
}: {
  screen: string;
  tab: PaletteTab;
  query?: string;
  viewport: Viewport;
  rowActive: boolean;
  beneath?: PaletteViewer;
  children: ReactNode;
}) {
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome
          viewport={viewport}
          published
          layered
          publishedSubject={beneath.subject}
          access={beneath.access}
          {...(beneath.commentsTab === undefined
            ? {}
            : { commentsTab: beneath.commentsTab })}
        />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className="fo-viewer-surface fo-canvas-panel fo-canvas-panel-searching fo-command-palette"
      >
        <Panel
          moklyInstance="panel-command-palette"
          label={title}
          header={
            <>
              <h1 className="fo-sr-only">{title}</h1>
              <div className="fo-canvas-panel-search">
                <PaletteSearch tab={tab} query={query} viewport={viewport} />
              </div>
            </>
          }
          actions={
            <Action
              instance="command-palette-close"
              label="Close"
              tone="quiet"
              size="sm"
              to={beneath.close}
            />
          }
          {...(viewport === "mobile"
            ? {}
            : { footer: <KeyStrip rowActive={rowActive} /> })}
        >
          <PaletteTabs tab={tab} />
          <div className="fo-palette-results fo-panel-stack">{children}</div>
        </Panel>
      </div>
    </div>
  );
}
