import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { Panel } from "../../../entries/layout/panel.mockup";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { MacWindowControls, macWindowClass } from "../mac-window";
import { Action } from "../page-parts";

import type { DrawnAccount } from "./account-trigger";
import { ViewerChrome } from "./chrome";
import type { BarPresence } from "./presence-person";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess, AgentTab } from "./published-viewer";

/**
 * Whether a page takes the published path: only the `default` state with an
 * `undefined` stage body does. Any other body, also `false`, takes the fallback.
 */
export function isPublishedPath(state: ScreenState, body: ReactNode): boolean {
  return state === "default" && body === undefined;
}

/**
 * The two forms of a viewer entry. The published form draws the ready viewer,
 * whose own slots name the publication: it takes the subject, the view, the
 * people in its bar, and refuses a
 * `publication` and a stage body. The fallback form draws the cloud's bar,
 * which shows the `publication` that it requires, above the stage body. While
 * the route reads the project, it takes that read as `waiting` instead.
 */
type ViewerScreenProps = {
  id: string;
  state: ScreenState;
  viewport: Viewport;
  /** Who the bar calls the reader, or nobody signed in, when it is not Cal. */
  account?: DrawnAccount;
  workspace?: string;
  project?: string;
  /** An entry drawing one of the stage's own situations names itself. */
  screen?: string;
  /** Whether the page draws the Mac app window around the viewer. */
  macApp?: boolean;
} & (
  | {
      published: true;
      heading: string;
      publishedSubject?: PublishedSubject;
      view?: "all" | "changes";
      /** The people who have the project open, which the bar shows. */
      presence?: BarPresence;
      /** What the reader has of the agents panel, which is all by default. */
      access?: AgentAccess;
      /** The agents panel open on its tab of the right panel. */
      agent?: AgentTab;
      publication?: never;
      children?: never;
      waiting?: never;
    }
  | ({
      published?: false;
      publication: ReactNode;
      publishedSubject?: never;
      view?: never;
      presence?: never;
      access?: never;
      agent?: never;
    } & (
      | { heading: string; children?: ReactNode; waiting?: never }
      /**
       * The project read the route still runs: the whole frame waits for it,
       * the heading names it, and the frame draws the stage's waiting card.
       */
      | { waiting: string; heading?: never; children?: never }
    ))
);

/**
 * A viewer entry: the chrome and the stage are the page, so the whole hosted
 * viewer is the document's main landmark and the top bar carries its heading.
 * The caller chooses the form, and a page chooses it with `isPublishedPath`.
 */
export function ViewerScreen({
  id,
  state,
  viewport,
  heading,
  account,
  workspace,
  project,
  screen,
  macApp = false,
  published,
  publishedSubject,
  view,
  presence,
  access,
  agent,
  publication,
  waiting,
  children,
}: ViewerScreenProps) {
  return (
    <div
      className={
        "folio-root fo-viewer-screen" + (macApp ? " " + macWindowClass : "")
      }
      data-mkc-screen={screen ?? stateScreenPath(id, state)}
    >
      {!published && (
        <a className="skip-link" href="#main">
          Skip to content
        </a>
      )}
      {published ? (
        <ViewerChrome
          viewport={viewport}
          heading={heading}
          account={account}
          workspace={workspace}
          project={project}
          published
          publishedSubject={publishedSubject}
          view={view}
          {...(presence === undefined ? {} : { presence })}
          {...(access === undefined ? {} : { access })}
          {...(agent === undefined ? {} : { agent })}
        />
      ) : (
        <main id="main" className="fo-viewer-main">
          <ViewerChrome
            viewport={viewport}
            heading={heading}
            publication={publication}
            account={account}
            workspace={workspace}
            project={project}
            waiting={waiting}
          >
            {children}
          </ViewerChrome>
        </main>
      )}
      {macApp && <MacWindowControls />}
    </div>
  );
}

/** What a panel's key strip names: whether a row is active for its keys. */
export interface PanelKeys {
  rowActive: boolean;
}

/**
 * The keys that the strip names, each before what it does, and whether it
 * acts on the active row.
 */
const keyHints = [
  { keys: ["↑", "↓"], does: "Move", onRow: true },
  { keys: ["↵"], does: "Open", onRow: true },
  { keys: ["esc"], does: "Close", onRow: false },
] as const;

/**
 * The keys that end a panel, in the app's markup: Move and Open while a row
 * is active, and Close always, each key in a small cap before what it does.
 * Like the app's strip, it is hidden from assistive technology.
 */
export function KeyStrip({ rowActive }: PanelKeys) {
  const shown = keyHints.filter((hint) => rowActive || !hint.onRow);
  return (
    <div className="fo-panel-keys" aria-hidden="true">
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
 * A viewer entry with one of its slots open: the panel is the subject, so it
 * takes the document's main landmark and heading and the viewer beneath is
 * inert, exactly as the settings dialog is hosted. The panel owns the
 * screen's one filled action, so the bar's Share beneath it keeps the
 * secondary tone.
 *
 * There is no skip link. Everything before the panel is the inert backdrop, so
 * there is nothing between the start of the document and the main landmark for
 * a reader to skip; the panel is already the first thing they reach.
 *
 * A panel led by its search draws the field in the bar in place of the
 * visible title, as the switcher does. The title stays the document's
 * heading for assistive technology, visually hidden.
 *
 * A panel whose keys move through its rows ends with those keys after its
 * body, as the app's panel does, in a desktop drawing only: a phone's sheet
 * names no keys, because a touch reader has none.
 */
export function ViewerPanelScreen({
  id,
  state,
  viewport,
  title,
  subtitle,
  close,
  screen,
  search,
  keys,
  presence,
  account,
  children,
}: {
  id: string;
  state: ScreenState;
  viewport: Viewport;
  title: string;
  subtitle?: string;
  /** Where Close leads, or nowhere where no drawing shows it. */
  close?: string;
  /** An entry drawing one of the panel's own situations names itself. */
  screen?: string;
  /** The search that leads the panel, in the bar in place of the title. */
  search?: ReactNode;
  /** The panel's keys, when its keys move through its rows. */
  keys?: PanelKeys;
  /** The people in the bar of the viewer beneath. */
  presence?: BarPresence;
  /** Who the bar of the viewer beneath calls the reader. */
  account?: DrawnAccount;
  children: ReactNode;
}) {
  return (
    <div
      className="folio-root fo-viewer-screen"
      data-mkc-screen={screen ?? stateScreenPath(id, state)}
    >
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome
          viewport={viewport}
          published
          layered
          account={account}
          {...(presence === undefined ? {} : { presence })}
        />
      </LayerBeneath>
      <div
        id="main"
        role="main"
        className={
          search === undefined
            ? "fo-viewer-surface fo-canvas-panel"
            : "fo-viewer-surface fo-canvas-panel fo-canvas-panel-searching"
        }
      >
        <Panel
          moklyInstance={"panel-" + id.replaceAll("/", "-")}
          label={title}
          header={
            search === undefined ? (
              <>
                <h1 className="fo-viewer-panel-title">{title}</h1>
                {subtitle && (
                  <span className="fo-viewer-panel-subtitle">{subtitle}</span>
                )}
              </>
            ) : (
              <>
                <h1 className="fo-sr-only">{title}</h1>
                <div className="fo-canvas-panel-search">{search}</div>
              </>
            )
          }
          actions={
            <Action
              instance={id.replaceAll("/", "-") + "-close"}
              label="Close"
              tone="quiet"
              size="sm"
              to={close}
            />
          }
          {...(keys === undefined || viewport === "mobile"
            ? {}
            : { footer: <KeyStrip rowActive={keys.rowActive} /> })}
        >
          {children}
        </Panel>
      </div>
    </div>
  );
}
