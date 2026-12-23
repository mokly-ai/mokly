import type { Viewport } from "@mokly/mokly";

import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";
import { useMockupRenderContext } from "../../../render-context";

import { AccountMenu, MoreSheetRows } from "./account-menu";
import { ViewerChrome } from "./chrome";
import { GuestContext } from "./guest-draft";
import type { Guest } from "./guest-draft";
import { ViewerPanelScreen } from "./screen";

export function GuestDraftScreen({ viewport, guest, open }: { viewport: Viewport; guest: Guest; open?: boolean }) {
  const { colorScheme } = useMockupRenderContext();
  return (
    <GuestContext value={guest}>
      {viewport === "mobile" && open ? (
        <ViewerPanelScreen id="app/viewer/branch" state="default" viewport={viewport} title="More" close="app/viewer/branch" screen="app/viewer/branch">
          <MoreSheetRows scheme={colorScheme} />
        </ViewerPanelScreen>
      ) : (
        <div className="folio-root fo-viewer-screen" data-mkc-screen="app/viewer/branch">
          <ViewerChrome viewport={viewport} heading={sample.project + " · " + publication.branch} published access="none" />
          {guest === "b" && open && (
            <div className="fo-canvas-menu-layer fo-full-bar-only">
              <AccountMenu scheme={colorScheme} />
            </div>
          )}
        </div>
      )}
    </GuestContext>
  );
}
