import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import { CatalogueLinks } from "../../../components/catalogue-links";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import { useMockupRenderContext } from "../../../render-context";

import { MorePopover, MoreSheetRows } from "./account-menu";
import { signInPath, signedOut } from "./account-trigger";
import { ViewerChrome } from "./chrome";
import { ViewerPanelScreen } from "./panel-screen";

/** The drawing of the viewer for a reader who is not signed in. */
const signedOutPath = "app/viewer/branch/signed-out";

/**
 * A public project's ready viewer for a reader who is not signed in. The full
 * bar names the project in text and offers Sign in in the avatar's place, and
 * the Threads panel and the Agent tab are absent. The compact bar's one place
 * for Sign in is More, so a narrow desktop window draws More open under its
 * trigger, and a phone draws More as its bottom sheet over the inert viewer.
 * No drawing shows this reader's closed phone viewer, History or Share, so
 * those controls lead nowhere, not to the drawings of a signed-in reader.
 */
export function ViewerSignedOutScreen({ viewport }: { viewport: Viewport }) {
  const { colorScheme } = useMockupRenderContext();
  return (
    <>
      {viewport === "mobile" ? (
        <ViewerPanelScreen
          id="app/viewer/branch"
          state="default"
          viewport={viewport}
          title="More"
          screen={signedOutPath}
          account={signedOut}
        >
          <MoreSheetRows scheme={colorScheme} signedIn={false} />
        </ViewerPanelScreen>
      ) : (
        <div
          className="folio-root fo-viewer-screen"
          data-mkc-screen={signedOutPath}
        >
          <ViewerChrome
            viewport={viewport}
            heading={sample.project + " · " + publication.branch}
            published
            account={signedOut}
          />
          <div className="fo-canvas-menu-layer fo-compact-bar-only">
            <MorePopover scheme={colorScheme} signedIn={false} />
          </div>
        </div>
      )}
      <CatalogueLinks>
        <MockLink to={signInPath}>Sign in</MockLink>
      </CatalogueLinks>
    </>
  );
}
