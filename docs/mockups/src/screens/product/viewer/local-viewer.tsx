import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { MockLink } from "@mokly/mokly";

import { CatalogueLinks } from "../../../components/catalogue-links";
import { localRepository, shownCheckout } from "../../../fixtures/local-mode";
import { MacWindowControls, macWindowClass } from "../mac-window";
import { ViewerStage } from "../shell";

import {
  LocalBar,
  LocalSlotCenter,
  LocalSlotEnd,
  LocalSlotStart,
} from "./local-bar";
import type { LocalSignIn } from "./local-bar";
import type { CheckoutShows } from "./local-pill";
import { PublishedViewer } from "./published-viewer";
import type { AgentTab } from "./published-viewer";

// status: "ahead" (local mode)

/** The folder of local mode's drawings. */
export const localPath = "product/viewer/standalone/local";

/**
 * The drawings of local mode, which each local drawing links below its
 * screen, so a reviewer reaches each one from the others.
 */
const localDrawings = [
  { path: localPath, label: "Local checkout" },
  { path: localPath + "/switcher", label: "Switcher" },
  { path: localPath + "/repositories", label: "Repositories" },
  { path: localPath + "/more", label: "More" },
  { path: localPath + "/first-run", label: "First run" },
  { path: localPath + "/first-run/folder", label: "Folder outside Git" },
  { path: localPath + "/host", label: "Host states" },
  { path: localPath + "/agent", label: "Agent tab" },
  { path: localPath + "/start", label: "Start place" },
  { path: localPath + "/start/worktree", label: "New worktree" },
  { path: "product/viewer/standalone/mac-app", label: "Viewer in the Mac app" },
] as const;

/** Links below a local drawing to the other local drawings. */
export function LocalLinks({ current }: { current: string }) {
  return (
    <CatalogueLinks>
      {localDrawings
        .filter((drawing) => drawing.path !== current)
        .map((drawing) => (
          <MockLink key={drawing.path} to={drawing.path}>
            {drawing.label}
          </MockLink>
        ))}
    </CatalogueLinks>
  );
}

/** The heading of a local drawing: the repository and the checkout's branch. */
function heading(branch: string): string {
  return localRepository.name + " · " + branch;
}

/**
 * A checkout's live screens: the ready viewer with local mode's content in
 * the package's top-bar slots, Browse, Inspect, Changes and the Agent tab in
 * its right panel, and the Changes tab with no Mokly check, because the
 * checkout has no pull request's publication. `agent` opens the right panel
 * on the Agent tab, and `layered` says that a panel is open over the viewer.
 */
export function LocalViewer({
  viewport,
  signIn = "signed-in",
  shows = "local",
  branch = shownCheckout.branch,
  agent,
  layered = false,
}: {
  viewport: Viewport;
  signIn?: LocalSignIn;
  shows?: CheckoutShows;
  branch?: string;
  agent?: AgentTab;
  layered?: boolean;
}) {
  return (
    <PublishedViewer
      viewport={viewport}
      layered={layered || agent !== undefined}
      bar={{
        start: <LocalSlotStart viewport={viewport} />,
        center: (
          <LocalSlotCenter viewport={viewport} shows={shows} branch={branch} />
        ),
        end: <LocalSlotEnd viewport={viewport} signIn={signIn} />,
      }}
      {...(agent === undefined ? {} : { agent })}
    />
  );
}

/** A local viewer drawing in the Mac app's window, with the local links. */
export function LocalViewerPage({
  viewport,
  screen,
  signIn = "signed-in",
  shows = "local",
  branch = shownCheckout.branch,
  agent,
}: {
  viewport: Viewport;
  /** The drawing's own entry path. */
  screen: string;
  signIn?: LocalSignIn;
  shows?: CheckoutShows;
  branch?: string;
  agent?: AgentTab;
}) {
  return (
    <>
      <div
        className={"folio-root fo-viewer-screen " + macWindowClass}
        data-mkc-screen={screen}
      >
        <h1 className="fo-sr-only">{heading(branch)}</h1>
        <LocalViewer
          viewport={viewport}
          signIn={signIn}
          shows={shows}
          branch={branch}
          {...(agent === undefined ? {} : { agent })}
        />
        <MacWindowControls />
      </div>
      <LocalLinks current={screen} />
    </>
  );
}

/**
 * A checkout whose screens are not live in the Mac app's window: the cloud's
 * own bar in local mode above the dot-grid stage, which holds one card.
 */
export function LocalStagePage({
  viewport,
  screen,
  shows,
  signIn = "signed-in",
  children,
}: {
  viewport: Viewport;
  screen: string;
  shows: CheckoutShows;
  signIn?: LocalSignIn;
  children: ReactNode;
}) {
  return (
    <>
      <div
        className={"folio-root fo-viewer-screen " + macWindowClass}
        data-mkc-screen={screen}
      >
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <main id="main" className="fo-viewer-main">
          <h1 className="fo-sr-only">{heading(shownCheckout.branch)}</h1>
          <ViewerStage
            bar={<LocalBar viewport={viewport} shows={shows} signIn={signIn} />}
          >
            {children}
          </ViewerStage>
        </main>
        <MacWindowControls />
      </div>
      <LocalLinks current={screen} />
    </>
  );
}

/** The ready local viewer, signed in. */
export function LocalScreen({ viewport }: { viewport: Viewport }) {
  return <LocalViewerPage viewport={viewport} screen={localPath} />;
}

/** The ready local viewer while the app is signed out of Mokly. */
export function LocalSignedOutScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LocalViewerPage
      viewport={viewport}
      screen={localPath + "/signed-out"}
      signIn="signed-out"
    />
  );
}
