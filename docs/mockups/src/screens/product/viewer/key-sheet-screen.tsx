import { mockLink, type Viewport } from "@mokly/mokly";
import { KeySheet } from "@mokly/ui/key-sheet";
import "@mokly/ui/styles.css";

import "../../../../styles/product/viewer-key-sheet.css";
import { LayerBeneath } from "../../../components/layer-beneath";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import {
  viewerHostKeyGroups,
  viewerKeyGroups,
} from "../../../fixtures/viewer-keys";
import { useMockupRenderContext } from "../../../render-context";

import { ViewerChrome } from "./chrome";

/** The page of the key sheet over the viewer. */
export const viewerKeySheetPath = "app/viewer/branch/keys";

/** The page that Close returns to: the viewer without the sheet. */
const closeDestination = "app/viewer/branch";

/**
 * The key sheet over the viewer, as `?` opens it in the cloud: the package's
 * key sheet over the inert viewer, with the Single-key shortcuts switch on,
 * as by default, and every key by group in two columns, one in a bottom
 * sheet below the package's layout breakpoint. The keys of the embedded
 * shell come first, and the cloud's own keys, Comments, Agent, Switch branch,
 * Switch project and History, end the sheet in the Project group, which the
 * app gives the viewer. Close returns to the viewer. The package's document root gives
 * the sheet its own palette in the drawing's scheme. The sheet's title is
 * the package's second-level heading, so the page's heading stays beneath
 * it, as the application's page keeps its heading under the dialog.
 */
export function ViewerKeySheetScreen({ viewport }: { viewport: Viewport }) {
  const { colorScheme } = useMockupRenderContext();
  return (
    <div
      className="folio-root fo-viewer-screen"
      data-mkc-screen={viewerKeySheetPath}
    >
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome
          viewport={viewport}
          heading={sample.project + " · " + publication.branch}
          published
          layered
        />
      </LayerBeneath>
      <div id="main" role="main" className="fo-viewer-surface fo-key-sheet">
        <div
          className="mbk-document fo-key-sheet-place"
          data-mokly-theme={colorScheme}
        >
          <KeySheet
            closeHref={mockLink(closeDestination)}
            extraGroups={viewerHostKeyGroups}
            groups={viewerKeyGroups}
            platform="apple"
            singleKeys
          />
        </div>
      </div>
    </div>
  );
}
